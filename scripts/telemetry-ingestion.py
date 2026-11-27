import hashlib
import json
import math
import re
from datetime import datetime, timedelta, timezone


OPERATIONS = {
    "metrics.read", "warehouse.read", "lakehouse.read", "inventory.read",
    "browser.error", "browser.unhandled_rejection", "app.render",
    "rayfin_auth_claims", "askAssistant", "seedMyOrders",
}
STATUS_SCHEMA = (
    "id string, checkedAt timestamp, windowStart timestamp, windowEnd timestamp, "
    "lastEventAt timestamp, eventCount long, requestCount long, failedRequests long, "
    "measuredRequests long, requestP95Ms double, browserFailures long, serverErrorLogs long, "
    "pageViews long, probeSuccess boolean, probeStatus int, probeLatencyMs double, importedRows long"
)


def prepare_reporting(spark, delta_table, lakehouse_path):
    schemas = {
        "HealthEvents": "id string, occurredAt timestamp, signal string, operation string, outcome string, durationMs double, severity int",
        "HealthTrend": "bucket timestamp, signal string, observed long, failed long",
        "HealthStatus": STATUS_SCHEMA,
    }
    for table, schema in schemas.items():
        location = f"{lakehouse_path}/Tables/{table}"
        if not delta_table.isDeltaTable(spark, location):
            spark.createDataFrame([], schema).write.format("delta").save(location)
        spark.sql(f"CREATE TABLE IF NOT EXISTS {table} USING DELTA LOCATION '{location}'")


def parse_time(value):
    if not value:
        return None
    return datetime.fromisoformat(str(value).replace("Z", "+00:00")).astimezone(timezone.utc).replace(tzinfo=None)


def normalize_record(row, signal, app_id):
    timestamp = parse_time(row.get("timestamp"))
    if not timestamp or not row.get("itemId"):
        raise ValueError("Telemetry record is missing its timestamp or source ID.")
    operation = row.get("operation", "")
    operation = operation if operation in OPERATIONS else signal
    success = str(row.get("success", "")).lower()
    success = "success" if success == "true" else "failed" if success == "false" else "unknown"
    duration = row.get("durationMs")
    duration = float(duration) if duration not in (None, "") else None
    if duration is not None and (not math.isfinite(duration) or duration < 0):
        duration = None
    severity = row.get("severityLevel")
    severity = int(severity) if severity not in (None, "") else None
    return {
        "id": hashlib.sha256(f"{app_id}:{signal}:{row['itemId']}".encode()).hexdigest(),
        "occurredAt": timestamp,
        "signal": signal,
        "operation": operation,
        "outcome": success,
        "durationMs": duration,
        "severity": severity,
    }

def telemetry_query_error(signal, response):
    try:
        payload = response.json()
    except (ValueError, TypeError):
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    nested = payload.get("error")
    nested = nested if isinstance(nested, dict) else {}
    code = payload.get("code") or payload.get("errorCode") or nested.get("code")
    code = code if isinstance(code, str) and re.fullmatch(r"[a-zA-Z0-9_.-]{1,100}", code) else None
    request_id = response.headers.get("requestid") or response.headers.get("x-ms-root-activity-id") or payload.get("requestId")
    request_id = request_id if isinstance(request_id, str) and re.fullmatch(r"[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}", request_id) else None
    details = f"Telemetry query for {signal} failed: HTTP {response.status_code}"
    if code:
        details += f"; code {code}"
    if request_id:
        details += f"; RequestId {request_id}"
    return RuntimeError(details + ". Check notebook owner permissions and the app telemetry service. No checkpoint was advanced.")


def run():
    import notebookutils
    from delta.tables import DeltaTable

    if globals().get("PREPARE_ONLY", False):
        prepare_reporting(spark, DeltaTable, LAKEHOUSE_PATH)
        notebookutils.notebook.exit(json.dumps({"status": "prepared", "tables": ["HealthEvents", "HealthTrend", "HealthStatus"]}))
        return

    import requests
    from pyspark.sql import functions as F
    from pyspark.sql.types import StructType, StructField, StringType, TimestampType, DoubleType, IntegerType

    spark.conf.set("spark.sql.session.timeZone", "UTC")
    checked_at = datetime.now(timezone.utc).replace(tzinfo=None)
    headers = {
        "Authorization": "Bearer " + notebookutils.credentials.getToken("pbi"),
        "x-ms-workload-resource-moniker": APP_ID,
        "Content-Type": "application/json",
        "Accept": "application/x-ndjson",
    }
    schema = StructType([
        StructField("id", StringType(), False),
        StructField("occurredAt", TimestampType(), False),
        StructField("signal", StringType(), False),
        StructField("operation", StringType(), False),
        StructField("outcome", StringType(), False),
        StructField("durationMs", DoubleType(), True),
        StructField("severity", IntegerType(), True),
    ])
    events_path = LAKEHOUSE_PATH + "/Tables/HealthEvents"
    exists = DeltaTable.isDeltaTable(spark, events_path)
    status_path = LAKEHOUSE_PATH + "/Tables/HealthStatus"
    start = checked_at - timedelta(hours=24)
    if DeltaTable.isDeltaTable(spark, status_path):
        previous = spark.read.format("delta").load(status_path).first()
        if previous and previous.windowEnd:
            start = max(previous.windowEnd - timedelta(hours=2), checked_at - timedelta(days=30))

    queries = {
        "requests": "operation=name, success=tostring(success), durationMs=duration",
        "dependencies": "operation='dependencies', success=tostring(success), durationMs=duration",
        "pageViews": "operation='pageViews', durationMs=duration",
        "traces": "operation='traces', severityLevel",
        "exceptions": "operation='exceptions', success='false', severityLevel",
        "customEvents": "operation=tostring(customDimensions['app.operation']), success=tostring(customDimensions['app.success']), durationMs=todouble(customDimensions['app.duration_ms'])",
    }

    def query_window(signal, left, right):
        left_text = left.isoformat() + "Z"
        right_text = right.isoformat() + "Z"
        query = (
            f"{signal} | where timestamp >= datetime({left_text}) and timestamp < datetime({right_text}) "
            f"| project timestamp, itemId, {queries[signal]} | order by timestamp asc | take 10000"
        )
        response = requests.post(
            QUERY_URL, headers=headers,
            json={"kql": query, "timespan": "P30D", "maxRows": 10000},
            timeout=90, allow_redirects=False,
        )
        if response.status_code != 200:
            raise telemetry_query_error(signal, response)
        rows = [json.loads(line) for line in response.text.splitlines() if line.strip()]
        if len(rows) >= 10000:
            if right - left <= timedelta(seconds=1):
                raise RuntimeError("Telemetry volume exceeds the bounded ingestion window. Check capacity before advancing the checkpoint.")
            middle = left + (right - left) / 2
            return query_window(signal, left, middle) + query_window(signal, middle, right)
        return [normalize_record(row, signal, APP_ID) for row in rows]

    imported = 0
    cursor = start
    while cursor < checked_at:
        end = min(cursor + timedelta(hours=1), checked_at)
        records = []
        for signal in queries:
            records.extend(query_window(signal, cursor, end))
        if records:
            incoming = spark.createDataFrame(records, schema).dropDuplicates(["id"])
            if exists:
                DeltaTable.forPath(spark, events_path).alias("target").merge(
                    incoming.alias("source"), "target.id = source.id"
                ).whenNotMatchedInsertAll().execute()
            else:
                incoming.write.format("delta").save(events_path)
                exists = True
            imported += len(records)
        cursor = end

    if not exists:
        spark.createDataFrame([], schema).write.format("delta").save(events_path)
    DeltaTable.forPath(spark, events_path).delete(F.col("occurredAt") < F.lit(checked_at - timedelta(days=30)))
    events = spark.read.format("delta").load(events_path)
    recent = events.filter(F.col("occurredAt") >= F.lit(checked_at - timedelta(hours=24)))
    requests_data = recent.filter(F.col("signal") == "requests")
    totals = requests_data.agg(
        F.count("*").alias("requestCount"),
        F.sum(F.when(F.col("outcome") == "failed", 1).otherwise(0)).alias("failedRequests"),
        F.count("durationMs").alias("measuredRequests"),
        F.percentile_approx("durationMs", 0.95, 10000).alias("requestP95Ms"),
    ).first()
    counts = recent.agg(
        F.count("*").alias("eventCount"),
        F.sum(F.when((F.col("signal") == "customEvents") & (F.col("outcome") == "failed"), 1).otherwise(0)).alias("browserFailures"),
        F.sum(F.when((F.col("signal") == "traces") & (F.col("severity") >= 3), 1).otherwise(0)).alias("serverErrorLogs"),
        F.sum(F.when(F.col("signal") == "pageViews", 1).otherwise(0)).alias("pageViews"),
        F.max("occurredAt").alias("lastEventAt"),
    ).first()
    trend = recent.groupBy(F.window("occurredAt", "15 minutes"), "signal").agg(
        F.count("*").alias("observed"),
        F.sum(F.when(F.col("outcome") == "failed", 1).otherwise(0)).alias("failed"),
    ).select(F.col("window.start").alias("bucket"), "signal", "observed", "failed")
    trend.write.format("delta").mode("overwrite").option("overwriteSchema", "true").save(LAKEHOUSE_PATH + "/Tables/HealthTrend")

    probe_start = datetime.now(timezone.utc)
    try:
        probe = requests.get(PROBE_URL, headers=headers, timeout=30, allow_redirects=False)
        probe_success = probe.status_code == 200
        probe_status = probe.status_code
    except requests.RequestException:
        probe_success = False
        probe_status = 0
    probe_ms = (datetime.now(timezone.utc) - probe_start).total_seconds() * 1000
    status = [(
        APP_ID, datetime.now(timezone.utc).replace(tzinfo=None), checked_at - timedelta(hours=24), checked_at,
        counts.lastEventAt, counts.eventCount, totals.requestCount, totals.failedRequests or 0,
        totals.measuredRequests, float(totals.requestP95Ms) if totals.requestP95Ms is not None else None,
        counts.browserFailures or 0, counts.serverErrorLogs or 0, counts.pageViews or 0,
        probe_success, probe_status, probe_ms, imported,
    )]
    spark.createDataFrame(status, STATUS_SCHEMA).write.format("delta").mode("overwrite").save(status_path)
    for table in ("HealthEvents", "HealthTrend", "HealthStatus"):
        spark.sql(f"CREATE TABLE IF NOT EXISTS {table} USING DELTA LOCATION '{LAKEHOUSE_PATH}/Tables/{table}'")
    notebookutils.notebook.exit(json.dumps({"status": "success", "importedRows": imported, "eventsLast24h": counts.eventCount, "probeSuccess": probe_success}))


if __name__ == "__main__":
    run()
