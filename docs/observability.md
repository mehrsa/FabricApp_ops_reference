# Observability and health reports

[Home](../README.md) · [Previous: Assistant](assistant.md) · [Next: Validation](validation.md)

## What you will learn

Collection uses **Rayfin Observability**, not an independent browser logging service. `services.telemetry.enabled` is already true, and the frontend initializes `@microsoft/rayfin-telemetry/browser` from the existing client's runtime configuration.

Rayfin associates the app with an allocated **Application Insights** resource. The dedicated Lakehouse, scheduled ingestion notebook, and in-app health reports are custom additions. Enabling Rayfin telemetry does not automatically store logs in OneLake.

## Understand collection coverage

| Signal | Current collection | Fabric ingestion |
| --- | --- | --- |
| Page views | Enabled after browser initialization | Queries `pageViews` |
| Custom health events | Explicit `app.health` events: selected connector read outcomes/timings, browser errors, unhandled rejections, and React render failures | Queries `customEvents` |
| Server requests | Functions destination is reconciled when deployed with telemetry; verify actual emitted records | Queries `requests` |
| Application logs | No additional app-authored function logs or browser console capture configured | Queries `traces` if records exist |
| Detailed exceptions | No automatic browser exception instrumentation; current browser failure hooks emit custom events instead | Queries `exceptions` if records exist |
| Dependencies | No automatic Fetch/XHR instrumentation or app-authored dependency spans | Queries `dependencies` if records exist |
| Web vitals, previous-page timing, customer SDK delivery stats | Not opted in by this app | No dedicated reporting |
| General OpenTelemetry metrics | This browser setup does not initialize a general metrics export pipeline | Not part of this ingestion script |
| Fabric platform-internal logs and CLI usage | Separate from the customer's application telemetry | Not imported |

**Querying a table is not enabling its collection.** An error-severity custom event is not necessarily an exception record. Functions destination configuration alone does not prove server request/log coverage.

The app uses 100% sampling, disables SDK-managed browser storage and managed user context, avoids persistent sessions, and sanitizes page-view URLs to their origin. Explicit health events use bounded operation names and outcomes rather than raw errors or payloads. Additional console/error/HTTP instrumentation needs an explicit privacy and volume decision.

## Configure the Fabric reporting layer

The main [deployment workflow](deployment-reference.md#deploy-all-workloads-and-the-app) includes reporting setup. All reporting resources belong to the explicitly selected workspace; no notebook, endpoint, or telemetry destination is inherited from a previous workspace.

Prerequisites: supported Rayfin telemetry and server runtime configuration in the target environment, permission to query the deployed app's allocated resource (currently item Write), and permission to create/run the dedicated Lakehouse, notebook, and schedule. Preparation can run before the app exists.

For individual stages, run from the repository root. First prepare the reporting source after business provisioning, before deploying:

```powershell
# Read-only target and preparation plan.
npm run observability:provision -- --workspace-id '<your-workspace-guid>' --prepare

# After approval: create/reuse the local reporting tables and bind their SQL endpoint.
npm run observability:provision -- --workspace-id '<your-workspace-guid>' --prepare --apply
npm run validate:workspace -- --workspace-id '<your-workspace-guid>'
```

Preparation uses no app ID or telemetry query endpoint. It creates empty `HealthEvents`, `HealthTrend`, and `HealthStatus` tables only if absent, registers them in the reporting Lakehouse, and writes `HUB_HEALTH_ENDPOINT_ID` into ignored `rayfin\.env`. Existing reporting data is not replaced; an already prepared notebook and schedule are left intact. Empty tables make first-time connector deployment possible without presenting invented healthy snapshots.

Preview and deploy the app to that same workspace through the [deployment workflow](deployment-reference.md#deploy-all-workloads-and-the-app). Then verify the returned app ID and configure ingestion:

```powershell
# Read-only ingestion plan; the active recorded app must match both IDs.
npm run observability:provision -- --workspace-id '<your-workspace-guid>' --app-id '<deployed-app-guid>'

# After approval: configure this app's notebook, run ingestion, and verify scheduling.
npm run observability:provision -- --workspace-id '<your-workspace-guid>' --app-id '<deployed-app-guid>' --apply
```

`--workspace-id` is required for both phases. Ingestion rejects an active deployment in another workspace or a different `--app-id`; it never silently selects the old recorded app. The notebook's app ID, telemetry-query and probe URLs, OneLake path, and default Lakehouse workspace are checked against the target.

Before starting Spark, ingestion makes a small app-scoped telemetry query projecting only a timestamp. An empty successful response proves query access, not telemetry collection. Throttling and explicitly retriable server failures get at most three attempts; unclassified HTTP 500 responses, permission errors, and unsupported features stop with the available service code/request ID. The CLI preflight does not prove the notebook execution identity's access.

The script manages `FabricOpsObservability`, `FabricOpsTelemetryIngestion`, and a 15-minute schedule created only after a successful ingestion run, not the empty-table preparation run. It saves state in ignored `.provisioning\<workspace-guid>-observability.json`, rejects conflicting ownership or a different recorded app, and records the schedule's end date. A newly created schedule ends after one year; monitor and renew it through approved schedule administration rather than assuming it runs forever.

The `health` connector already uses `${HUB_WORKSPACE_ID}` and `${HUB_HEALTH_ENDPOINT_ID}`. Do not edit source-code GUIDs or substitute the Lakehouse item ID for its SQL endpoint ID. The standalone reporting command does not publish the app: after changing bindings, use the full wrapper to apply the connector and rebuild the frontend. For a failed ingestion step after successful deployment, rerun ingestion for that same verified app; a full source reset is unnecessary.

## Storage and report semantics

The notebook queries the app-associated resource using Application Insights table names, imports bounded time windows, deduplicates by source record identity, and retains sanitized records for 30 days.

| Table | Purpose |
| --- | --- |
| `HealthEvents` | Sanitized timestamp, signal, bounded operation, outcome, duration, and severity |
| `HealthTrend` | Observed and failed record counts per 15-minute bucket and signal |
| `HealthStatus` | Rolling 24-hour summary, checkpoint, latest event, and management reachability probe |

Messages, stacks, identities, URLs, and request bodies are excluded from the stored reporting projection. The notebook reads Application Insights into Fabric; this is not a general KQL data-source connector.

Administration displays observed function requests, explicit failure rate, request p95, custom health failures plus error-level trace counts, page views, request trends, and the latest 25 sanitized records. Detailed exception/dependency summaries are not separate KPI cards, even though their tables are queried.

**Limits:** zero records do not prove good health; unknown outcomes are not successes; missing buckets are not inferred zeros; counts are not sampling-adjusted totals. The reported "server error logs" count is error-level `traces` without a service-role filter, not independently proven server-only attribution. Browser failure counts reflect failed custom events, not all possible browser exceptions.

The management probe checks a management endpoint, not an end-to-end user journey or uptime. **Refresh health** rereads stored data; it does not run ingestion. The UI marks a snapshot stale when its window end is over 30 minutes old.

## Exercise: follow a deliberate signal

**Scenario:** Contoso's app administrator needs to confirm that a browser signal reaches Application Insights, persists in Fabric, and appears in stored health reporting. Complete the reporting-layer setup above and the [administrator setup](administration.md), and ensure the identity running the CLI query has app-resource query access. This measures application telemetry, not depot performance or uptime.

Use an approved development/validation environment; do not emit a test event on every production render.

1. Sign in, load **Operating picture**, and confirm successful source reads.
2. The existing `emitTelemetrySmokeTest()` helper in `packages\frontend\src\lib\telemetry.ts` emits `observability.smoke_test` and requests a flush. Invoke it once from an approved development validation path if you need a uniquely identifiable signal; it is not an existing UI button.
3. Query the app's allocated resource from the repository root:

```powershell
npx rayfin telemetry query "customEvents | where name == 'observability.smoke_test' | project timestamp, name, customDimensions | order by timestamp desc | take 10" --timespan PT1H --max-rows 10 --json
```

4. After a successful notebook run, inspect the Lakehouse's `HealthEvents` and `HealthStatus`, then open **Administration** as a test administrator and select **Refresh health**.

**Expected result:** the deliberate signal becomes queryable in the correct resource, sanitized records persist in Fabric, and the report checkpoint advances. Event names are not retained as a separate column in `HealthEvents`, so use timestamp/signal to inspect the sanitized record; do not expect the smoke-test name in the UI. The latest-25 table may not include every event.

Confirm the served `rayfin.config.json` workspace/item IDs and the smoke event's `fabric.workspace.id` / `fabric.item.id` properties identify this deployment. Inspect the reporting notebook's default Lakehouse workspace and query/probe paths in Fabric as well. Event properties are diagnostic client-supplied values; the app-associated query service, not those attributes, selects and authorizes the telemetry resource.

A flush, build, deployment, or successful empty query is not ingestion proof. If you did not invoke the helper, verify the observed `app.health` records instead of expecting a smoke-test row.

## Troubleshooting and data loss

Distinguish missing runtime configuration, emission/export failure, ingestion delay, query permissions, notebook failure, SQL endpoint readiness, and stale scheduling. Inspect the actual failure rather than hiding it behind loading.

### `System_Cancelled_Session_Statements_Failed`

This is a Spark session cancellation wrapper, not the underlying notebook exception. The deployment script identifies preparation versus ingestion and, when available, reads a bounded portion of the exact job's driver stdout to extract the telemetry HTTP status, service code, and request ID. It does not print arbitrary notebook output or provider response bodies. If logs are unavailable, use the reported notebook/job IDs to open that failed run in Fabric and inspect its cell error or driver stdout.

If the underlying error is `Telemetry query for requests failed: HTTP 500`, check the target app's Rayfin telemetry provisioning/query adapter and the notebook owner's item Write permission. A query that succeeds later suggests a temporary service/readiness problem, but does not prove the cause of the original HTTP 500. Do not repeatedly rerun Spark or reset resources to hide a permanent configuration or permission failure.

After query access recovers, resume just ingestion from the affected checkout:

```powershell
npm run observability:provision -- --workspace-id '<same-workspace-guid>' --app-id '<same-deployed-app-guid>' --apply
```

The existing app, Lakehouse, tables, and saved provisioning state are reused. A schedule is created only after successful ingestion. Then rerun the full deployment wrapper for that same workspace to finish any later validation/storage steps it did not reach. Do not delete `.provisioning`, recreate the workspace, or disable telemetry as a recovery step.

Disabling telemetry and deploying **deletes the allocated observability resource and access to its historical telemetry**. Do not use that as a reset exercise. It requires explicit owner approval; re-enabling creates an empty resource.

The version-matched documentation is in `packages\frontend\node_modules\@microsoft\rayfin-telemetry\assets\docs`, including `frontend.md`, `troubleshooting.md`, and `querying-and-debugging.md`. Implementation anchors are `packages\frontend\src\lib\telemetry.ts`, `scripts\telemetry-ingestion.py`, `scripts\provision-observability.mjs`, and `packages\frontend\src\components\health.tsx`.
