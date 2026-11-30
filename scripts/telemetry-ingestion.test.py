import importlib.util
from pathlib import Path
import unittest
from unittest.mock import MagicMock, patch

spec = importlib.util.spec_from_file_location("ingestion", Path(__file__).with_name("telemetry-ingestion.py"))
ingestion = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ingestion)


class TelemetryContractTests(unittest.TestCase):
    def test_query_failure_keeps_service_code_and_request_id_but_not_sensitive_provider_details(self):
        response = MagicMock(status_code=500)
        response.headers = {"requestid": "10000000-0000-0000-0000-000000000001"}
        response.json.return_value = {"error": {"code": "AdapterNotReady", "message": "private provider payload"}}
        error = ingestion.telemetry_query_error("requests", response)
        self.assertIn("Telemetry query for requests failed: HTTP 500", str(error))
        self.assertIn("code AdapterNotReady", str(error))
        self.assertIn(response.headers["requestid"], str(error))
        self.assertIn("No checkpoint was advanced", str(error))
        self.assertNotIn("private", str(error))

    def test_query_failure_tolerates_non_json_and_untrusted_error_fields(self):
        response = MagicMock(status_code=403)
        response.headers = {"requestid": "private provider payload"}
        response.json.side_effect = ValueError("non-JSON body")
        self.assertIn("HTTP 403", str(ingestion.telemetry_query_error("requests", response)))
        response.json.side_effect = None
        response.json.return_value = {"code": "private provider payload", "requestId": "private provider payload"}
        error = str(ingestion.telemetry_query_error("requests", response))
        self.assertNotIn("private", error)
        self.assertNotIn("RequestId", error)

    def test_prepares_missing_tables_without_overwriting_existing_records(self):
        spark = MagicMock()
        delta = MagicMock()
        delta.isDeltaTable.side_effect = lambda _, location: location.endswith("/HealthEvents")
        ingestion.prepare_reporting(spark, delta, "abfss://target/lakehouse")
        writes = spark.createDataFrame.return_value.write.format.return_value.save
        self.assertEqual([call.args[0] for call in writes.call_args_list], [
            "abfss://target/lakehouse/Tables/HealthTrend",
            "abfss://target/lakehouse/Tables/HealthStatus",
        ])
        spark.createDataFrame.return_value.write.mode.assert_not_called()
        self.assertEqual(spark.sql.call_count, 3)
        spark.reset_mock()
        delta.isDeltaTable.side_effect = None
        delta.isDeltaTable.return_value = True
        ingestion.prepare_reporting(spark, delta, "abfss://target/lakehouse")
        spark.createDataFrame.assert_not_called()

    def test_preparation_needs_no_deployed_app_or_telemetry_token(self):
        notebookutils = MagicMock()
        tables = MagicMock()
        requests = MagicMock()
        with patch.dict("sys.modules", {"notebookutils": notebookutils, "delta": MagicMock(), "delta.tables": tables, "requests": requests}), \
                patch.dict(ingestion.__dict__, {"PREPARE_ONLY": True, "spark": MagicMock(), "LAKEHOUSE_PATH": "abfss://target/lakehouse"}), \
                patch.object(ingestion, "prepare_reporting") as prepare:
            ingestion.run()
            prepare.assert_called_once()
        notebookutils.credentials.getToken.assert_not_called()
        requests.get.assert_not_called()
        requests.post.assert_not_called()
        notebookutils.notebook.exit.assert_called_once()

    def test_normalizes_success_duration_and_deduplicates_by_source_id(self):
        row = {"timestamp": "2026-11-26T21:26:34.0555942Z", "itemId": "source", "operation": "askAssistant", "success": "False", "durationMs": "17.5"}
        value = ingestion.normalize_record(row, "requests", "app")
        self.assertEqual(value["outcome"], "failed")
        self.assertEqual(value["durationMs"], 17.5)
        self.assertEqual(value["id"], ingestion.normalize_record(row, "requests", "app")["id"])
        self.assertNotEqual(value["id"], ingestion.normalize_record(row, "requests", "other-app")["id"])

    def test_discards_sensitive_payloads_and_unknown_operation_names(self):
        row = {"timestamp": "2026-11-26T21:26:34Z", "itemId": "source", "operation": "customer supplied text", "message": "private payload", "customDimensions": {"token": "private"}, "durationMs": "NaN"}
        value = ingestion.normalize_record(row, "traces", "app")
        self.assertEqual(value["operation"], "traces")
        self.assertEqual(value["outcome"], "unknown")
        self.assertIsNone(value["durationMs"])
        self.assertNotIn("private", str(value))

    def test_rejects_rows_without_a_stable_source_identity(self):
        with self.assertRaises(ValueError):
            ingestion.normalize_record({"timestamp": "2026-11-26T21:26:34Z"}, "requests", "app")


if __name__ == "__main__":
    unittest.main()
