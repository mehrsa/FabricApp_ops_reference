# Deployment and operations reference

[Home](../README.md) | [Learning guides](../README.md#learn-the-features) | [Validation checklist](validation.md)

This detailed runbook preserves the deployment, authorization, and provider procedures. Start with the [README](../README.md) for first-run setup, then use the feature guides for exercises. All commands below run from the repository root.

Contoso Operations is a Rayfin 2.0.1 / Microsoft Fabric showcase for a fictional industrial-components supplier: analytics plus an operational order workbench, private documents, custom-role administration, and a switchable Foundry / Fabric IQ assistant. All business records are explicitly synthetic. Existing technical resource names and deployment identifiers are intentionally retained.

## What runs where

| Screen / behavior | Feature and data |
| --- | --- |
| Order workbench | App-managed Fabric SQL Database; persistent CRUD; owner/admin row policies |
| Revenue by region | Native semantic-model connector, delegated DAX, three governed measures |
| Annual revenue chart | Native Warehouse connector; 48 monthly/regional records, grouped in the browser |
| Fulfillment pulse | Native Lakehouse SQL analytics connector; 12 depots ingested as a Delta table |
| Inventory watch | Native SQL Database connector; separate 16-row inventory database |
| Document locker | Rayfin Storage in workload-managed OneLake; owner-only upload/download/list/delete, 10 MB limit |
| Administration | Signed `appRole` claim from a trusted, parameterized `Memberships` SQL lookup |
| AI assistant: Foundry | Rayfin Function calls Azure OpenAI; grounding comes only from caller-authorized operational orders |
| AI assistant: Fabric IQ | Native `fabriciqmcp` connector; delegated questions over the `FabricOpsMetrics` Power BI model |
| Application health | Rayfin Observability collects into Application Insights; a separate notebook persists sanitized health snapshots in a dedicated Fabric Lakehouse |

Each screen labels its underlying feature. Business analytics use React/HTML/CSS; the Administration health view uses Fabric visuals KPI cards and a Vega chart. Both app roles can select Foundry or Fabric IQ, subject to the selected provider's permissions and configuration. Eventhouse and published Fabric Data Agent integration are not included; Fabric IQ is a distinct managed connector.

## Architecture

The in-app **Architecture** page contains the connected SVG diagram, trust boundaries, and expandable authorization policies. This overview describes the same implementation, not live service health:

```mermaid
flowchart LR
  Entra["Microsoft Entra ID"] --> Session["Signed Rayfin session<br/>subject + appRole"]
  Session --> App["Protected React app<br/>AuthGate + provider selector"]

  subgraph Fabric["Microsoft Fabric"]
    Session
    Data["Data API Builder<br/>owner/admin policies"] --> Orders["App-managed SQL<br/>WorkOrder + Memberships"]
    GraphQL["Application-auth GraphQL connectors"] --> Warehouse["FabricOpsWarehouse"]
    GraphQL --> Lakehouse["Lakehouse SQL endpoint"]
    GraphQL --> Inventory["Separate inventory SQL database"]
    DAX["Delegated DAX connector"] --> Metrics["FabricOpsMetrics<br/>Power BI semantic model"]
    Storage["Owner-only Storage authorization"] --> OneLake["Workload-managed OneLake"]
    Function["askAssistant Function"] -->|Caller-scoped read: max 100 orders| Orders
    IQ["Native Fabric IQ MCP connector<br/>app-session BaaS route"] -->|Delegated AskPowerBI| Metrics
  end

  App --> Data
  App --> GraphQL
  App --> DAX
  App --> Storage
  App -->|Foundry selected| Function
  App -->|Fabric IQ selected| IQ
  Function -->|Question + authorized order snapshot| Foundry["External Azure OpenAI / Foundry<br/>server-side secrets"]
```

Analytics connectors run in parallel. Fabric IQ uses the same Power BI model as the analytics view, but receives neither operational orders nor private documents. Its delegated Power BI permissions are separate from `appRole` and order ownership. Only the Foundry route sends an authorized order snapshot to the separately configured Azure OpenAI resource. Responses return along their originating routes.

## Prerequisites

- Node.js 24 and npm; PowerShell 5.1+ or PowerShell 7 for the deployment wrapper.
- Azure CLI signed into the intended tenant (`az login`) and Rayfin signed into that same tenant (`npx rayfin login`).
- Access to the approved package registry for the pinned Microsoft SDK packages. Authenticate through your organization's registry tooling; never commit registry credentials.
- A Fabric-capacity-backed workspace with Fabric Apps, SQL Database, Warehouse, Lakehouse, semantic models, and OneLake available. The provisioning account needs permission to create/seed these items, direct SQL access, and OneLake write access.
- The target region must enable dynamic claims and the claims provider's `WithSql` access. Direct Entra exchanges additionally require the delegated `Item.Execute.All` scope; ordinary Azure CLI tokens may lack it.
- The semantic-model owner needs the tenant/capacity permissions for query execution. App users need item Execute access, and source permissions where delegated access requires them.
- Fabric IQ requires its managed backend adapter to be available in the target Fabric environment and the caller to have access to the selected Power BI model. Connector authoring alone does not prove either condition.
- Observability and server-written runtime configuration must be supported in the target environment. The deployment account needs app-resource telemetry query access (currently item Write), notebook execution permissions, and permission to create the reporting Lakehouse and schedule. Local settings cannot enable Fabric service-side gates.

Repository access alone cannot grant cloud, package-feed, SQL, or tenant permissions. Do not make ordinary app users workspace administrators to open the app; workspace/SQL administrators can bypass app-level row policies.

## Deploy all workloads and the app

Run from this repository's root. Every deployment requires an explicit workspace GUID; there is no default target.

```powershell
npm ci
az login
npx rayfin login

# Read-only plan:
.\scripts\deploy.ps1 -WorkspaceId '<your-workspace-guid>'

# Explicit approval to create/seed the demo workloads and publish:
.\scripts\deploy.ps1 -WorkspaceId '<your-workspace-guid>' -Apply
```

The wrapper provisions `FabricOpsWarehouse`, `FabricOpsLakehouse`, `FabricOpsInventory`, and `FabricOpsMetrics`, then prepares `FabricOpsObservability` and its three reporting tables in that same workspace. Preparation needs no existing app or telemetry destination and does not overwrite existing tables.

It writes bindings into ignored `rayfin\.env`, verifies that every source connector uses those bindings, runs typecheck, build, lint, tests and pack validators, previews the exact workspace, and publishes using `rayfin up --json`. After verifying the returned workspace/app and all six connector results, it configures `FabricOpsTelemetryIngestion` for that specific deployed app, runs ingestion, and verifies its schedule. Storage is applied twice, requiring a no-change second apply, followed by the CLI endpoint-status check. It never uses `--force` or silently reuses an unrecorded same-named app.

Warehouse, both Lakehouse SQL connectors (`lakehouse` and `health`), and inventory must each report generation success. The semantic-model and Fabric IQ connectors intentionally report `skipped/non-graphql-connector` because they use native invocation routes; verify them through the dashboard and signed-in assistant before calling the deployment complete. Static validation covers the authored health visual specification, not the layout of the HTML/CSS business charts; both still require browser checks.

Rayfin allocates telemetry for the target app; no Application Insights connection string is copied from an earlier deployment. The reporting notebook's query/probe endpoints, app ID, OneLake path, and default Lakehouse workspace are all derived from the verified target. A small telemetry-query preflight runs before launching ingestion in Spark; permanent/unclassified failures stop with service diagnostics rather than starting a notebook that cannot query. See the [Observability guide](observability.md#system_cancelled_session_statements_failed) for failure recovery, collection limits, and ingestion verification. The app can already be published if the later ingestion step fails; the wrapper stops and does not report reporting setup as complete.

The CLI prints a protected hosting URL and a Fabric app link. Sign in, open **Order workbench**, and select **Initialize my orders** for a personal eight-order sample portfolio.

For macOS/Linux, run the underlying stages in the same order:

```text
npm run provision -- --workspace-id <GUID>
npm run observability:provision -- --workspace-id <GUID> --prepare
npm run provision -- --workspace-id <GUID> --apply
npm run observability:provision -- --workspace-id <GUID> --prepare --apply
npm run validate:workspace -- --workspace-id <GUID>
npm run typecheck
npm run build
npm run lint
npm test
npm run validate:functions
npm run validate:visual
npx rayfin up -n --workspace-id <GUID> --json
npx rayfin up --workspace-id <GUID> --json
# Inspect deployment.fabricWorkspaceId, deployment.rayfinItemId, and all six generate results before continuing.
npm run observability:provision -- --workspace-id <GUID> --app-id <deployed-app-GUID> --apply
npm run validate:workspace -- --workspace-id <GUID>
npx rayfin up storage apply
npx rayfin up storage apply
npx rayfin up status --json
```

### Repeatability and safety

Provisioning keeps IDs and completed seed markers in ignored `.provisioning\<workspace-guid>.json`. Re-running preserves existing operational edits and skips completed analytics seeds. A same-named analytical item is adopted only when its saved ID or the exact managed-description marker matches; unrelated items are refused. Keep this state when resuming an interrupted deployment. Recreated items receive fresh seed markers. Semantic-model data is embedded synthetic M data, so it has no external gateway or user-specific file dependency.

The Lakehouse SQL analytics endpoint provisions separately from the Lakehouse item. Before writing connector bindings, provisioning rereads its metadata and waits for a successful status and endpoint ID (up to 60 checks, 10 seconds apart). A failed status stops immediately. If an earlier checkout stopped with `Missing provisioned binding HUB_LAKEHOUSE_ENDPOINT_ID`, update the checkout and rerun the same `deploy.ps1` command with `-Apply`; do not delete the workloads or saved provisioning state. If readiness times out, check `FabricOpsLakehouse`'s SQL analytics endpoint in Fabric before retrying.

The endpoint can still need additional time before a connector can attach, even after its metadata reports successful provisioning. In testing, a Lakehouse connector failure with `400 Bad Request: Source attachment failed` succeeded on a later retry. The wrapper reports this as `Required connector lakehouse did not complete its generation path`; the rest of the app may already be deployed. Allow additional time, then run this from the same checkout:

```powershell
npx rayfin up connector apply --name lakehouse --verbose --json
```

After the connector succeeds, rerun the original `deploy.ps1` command with the same workspace GUID and `-Apply` to complete the remaining checks. Preserve the workloads and `.provisioning` state. If the attachment continues to fail, check the SQL analytics endpoint, source bindings, and permissions rather than assuming every attachment error is a readiness delay; retain the reported `RootActivityId` for service investigation.

The source connectors in `rayfin\rayfin.yml` use required `${HUB_*}` bindings rather than a previous deployment's IDs. Business provisioning writes `HUB_WORKSPACE_ID`, `HUB_WAREHOUSE_ID`, `HUB_LAKEHOUSE_ENDPOINT_ID`, `HUB_INVENTORY_ID`, and `HUB_METRICS_ID`; reporting preparation writes `HUB_HEALTH_ENDPOINT_ID`. The endpoint IDs are SQL analytics endpoint IDs, not Lakehouse item IDs. Authored schemas and policies are preserved.

Clear `HUB_*` shell overrides before provisioning: the scripts reject them before any remote writes. Workspace switches discard the old Health binding until the new reporting preparation succeeds. `npm run validate:workspace -- --workspace-id <GUID>` refuses missing bindings, a mismatched workspace, literal/alternate connector targets, or conflicting shell values. Do not rerun `connector add --yes` over authored entities.

### Moving to your own workspace

Run the full `deploy.ps1` workflow with the new workspace GUID. Do not copy `.provisioning`, `rayfin\.env`, `rayfin\.deployments.json`, or generated frontend configuration from somebody else's checkout. Those ignored files represent local provisioning/deployment state, not portable defaults. Existing deployments in other workspaces are not deleted or queried by the reporting preparation step.

The frontend build reads the same `HUB_WORKSPACE_ID` and `HUB_METRICS_ID` used by the metrics connector. Fabric IQ checks that the compiled source workspace matches the client's resolved runtime workspace before invoking the model. Rebuild and deploy after changing workspaces; copying only a previous static bundle is intentionally rejected. The committed redirect allowlist contains local development origins only; the CLI adds the actual target hosting origin at deployment.

For an existing test deployment affected by the old Health reference, update this checkout and rerun the full wrapper with that test workspace's GUID. It creates/reuses the local reporting resources, replaces the connector binding, and configures ingestion against the test app. It does not remove the old workspace's telemetry, Lakehouse, notebook, or schedule. Review any obsolete schedule separately with its owner; disabling telemetry is not a repair step.

Warehouse and Lakehouse metadata do not report primary keys; their entities are deliberately keyless and read-only. No foreign keys were reported, so no relationships were invented.

If upgrading a starter deployment reports a destructive migration, stop and inspect the affected tables. The wrapper does not approve data loss; an owner must separately review and explicitly authorize any destructive migration.

## Bootstrap an administrator

New users default to `operator`; no client can create or change a membership.

1. Sign in and copy your actual **Rayfin subject** from **Feature map**. Do not assume it is your Entra object ID or email.
2. In Fabric, identify this app's **app-managed SQL Database** item GUID. Do not select `FabricOpsInventory`.
3. Use a trusted SQL-authorized operator to run:

```powershell
# Plan, then apply using the actual subject and app-managed SQL item:
npm run role -- --workspace-id '<GUID>' --database-id '<app-sql-item-GUID>' --user-id '<Rayfin-subject>' --role admin
npm run role -- --workspace-id '<GUID>' --database-id '<app-sql-item-GUID>' --user-id '<Rayfin-subject>' --role admin --apply
```

The script uses parameterized SQL, creates a unique membership-user index, and upserts that entitlement. Use `--role operator` to demote. Sign out and back in after changes. Previously issued access tokens remain valid until expiry; this is not immediate revocation. Ambiguous membership rows cause claim issuance to fail closed.

Admin access reveals **Administration** and permits cross-owner operational reads/updates/deletes. Creation still requires the current caller as owner. Private documents stay owner-only even for admins. Shared synthetic analytics are intentionally readable to authenticated app users.

The row rules compile to database predicates enforced by the Rayfin data API, not browser filters or a separately installed SQL Server security policy. Direct privileged SQL access bypasses them. Ownership is not immutable: a direct client can transfer a row it already owns; the UI exposes only status/notes edits. Do not grant direct SQL access to untrusted app users.

## Use the AI assistant

Open **AI assistant**, then choose **Assistant provider**. Foundry remains the default; switching providers keeps their drafts and context separate.

### Fabric IQ: governed Power BI data

Select the **Fabric IQ** provider and try **What is total revenue by region?**, followed by **Which region has the highest revenue?** The current target is the verified synthetic `FabricOpsMetrics` model.

The connector is itemless: `fabriciqmcp`, delegated auth, literal `executeQuery`, and `config: {}`. No direct Fabric IQ endpoint or credentials are configured. The existing authenticated Rayfin client invokes `<app API base>/connector-invoke/fabriciq`; the managed adapter resolves the upstream service. The explicit `AskPowerBI` model argument comes from the provisioned `HUB_METRICS_ID`, not a literal in application code. The app-owned Vite mapping exposes only the workspace/model GUIDs, not credentials; it is separate from Rayfin's runtime telemetry configuration. Missing or mismatched workspace bindings produce an actionable error without calling IQ.

Follow-ups preserve complete terminal tool results in the IQ history. **New conversation** clears that history. Conversations remain in page state only and are lost when leaving the assistant page or reloading. Progress is shown when supplied; **Stop response** requests cooperative cancellation and discards stale callbacks. The read-only service may still finish. Each service invocation has a five-minute timeout, not an overall task deadline.

The UI presents the verified response envelope's `Answer` as untrusted text, with the full original response and references in a disclosure. Returned instructions, queries, and resource content are never executed. Permission, configuration, and tool failures are shown explicitly, without automatic retries. A schema-oriented request returned a non-retryable `InsufficientPrivileges` error during validation even though business queries succeeded; do not assume every model operation has the same permissions.

The CLI's default `/__private/connectors/fabriciq/invoke` management probe is not the browser route: its `404` does not establish Fabric IQ unavailability. Validate using the signed-in app SDK. The CLI's `--transport deployed` selects the BaaS route, but needs an app-session token; ordinary `rayfin login` provides a Fabric token, not that session. Never paste or log tokens to work around this distinction.

### Configure Foundry for operational orders

No Azure AI resource is provisioned. Until configured, **Foundry** returns **Configuration needed**, not a fabricated answer. This does not disable Fabric IQ.

After confirming the active Rayfin deployment, use masked prompts:

```powershell
npx rayfin secret set FOUNDRY_ENDPOINT
npx rayfin secret set FOUNDRY_DEPLOYMENT
npx rayfin secret set FOUNDRY_API_KEY
```

Use the Azure OpenAI resource root (for example `https://<resource>.openai.azure.com`), the **deployment name**, and its API key. The function uses the Azure OpenAI chat-completions API `2024-10-21`; the deployment must support that endpoint. Foundry project URLs and non-Azure inference endpoints are not accepted. Never paste the key into chat, frontend configuration, source files, command arguments, or a committed environment file.

The read-only Foundry function retrieves at most 100 caller-authorized orders, sends no files or IQ history, cites order numbers, limits response size, rejects endpoint redirects, and has no write tools. Operational text is untrusted context, not a security instruction. Model output must still be reviewed. A real Foundry answer cannot be verified until all three secrets are configured.

## Validate the actual deployment

Use the maintained [validation checklist](validation.md), including observability ingestion and administrator reports. The original business-feature checks follow for reference.

Static gates do not prove browser behavior. After deployment:

1. In a clean browser, verify the protected hosting sign-in gate. Sign in and reload; verify the current user is restored without stale-user content.
2. Confirm all four analytics panels settle. Compare East revenue `$787,800` with the checked-in DAX query and provisioned demo rows. Check chart bars, currency, percentages, mobile layout, keyboard focus, and light/dark themes; inspect application console errors.
3. Create an order, reload, edit status/notes, reload, delete, reload. A regular user must not read/update/delete another owner's row, create a row for another owner, or write memberships. Verify administrator cross-owner access separately.
4. Upload a small test file, reload, list and download it, compare bytes, delete, and reload. Verify another real user cannot list/download/delete it; administrators do not bypass document ownership.
5. With Foundry selected, confirm **Configuration needed** before setup. After setup, verify a grounded answer in both roles without another user's operational context leaking.
6. Select Fabric IQ and verify a real model question and follow-up, provider switching without mixed context, full response/reference disclosures, **New conversation**, progress when supplied, and **Stop response**. Permission failures must remain explicit; no returned query should execute in the app. Use an authenticated app-session invocation, not a management-only CLI probe.

### Historical deployment verification

These results describe earlier validation rounds, not a guarantee for a fresh checkout, changed app, or new deployment. Run the current checklist yourself; the telemetry additions require their own ingestion checks.

The requested workspace deployment passed typecheck, production build, lint, frontend tests, function contracts, and Foundry input/endpoint guard tests. Live SDK checks passed all four connectors, idempotent demo seeding, persistent operational CRUD across fresh authenticated sessions, exact-byte storage upload/download/delete, rejected forged-owner creation, rejected self-promotion, operator cross-owner denials, and administrator cross-owner operations. Storage apply reported no changes twice. Clean-browser protected hosting showed its Microsoft sign-in gate.

The Fabric IQ update passed 134 tests plus typecheck, production build, lint, and applicable validators. Real authenticated browser checks against the deployed backend passed IQ discovery, business questions and follow-ups, isolated provider context, cancellation, Foundry's configuration-needed state, and exact 1440/390-width layouts. The updated architecture diagram, dark mode, session restoration, and disposable order create/reload/update/delete checks passed with no application console errors. Post-deploy IQ execution succeeded through the actual app-session BaaS route.

Signed-in hosted-page and embedded-host browser checks remain explicitly deferred by the owner. The local authenticated frontend checks do not replace them. Successful Foundry inference remains deferred until model secrets are supplied.

## Development and cleanup

`npm run dev -- --workspace-id <GUID>` runs the authenticated local frontend and functions against the selected backend. Run `npm run typecheck` separately from builds; the frontend production build uses `--noCheck`. Local development does not establish that deployed dynamic claims or hosting authentication work.

To clean up, review your saved provisioning state and Rayfin deployment registry, then delete only the app and demo item GUIDs owned by that deployment in Fabric. The operational SQL database belongs to the app: review its lifecycle before removal. Removing a local folder does not delete cloud items. Never delete the workspace, its capacity, or unrelated existing items.
