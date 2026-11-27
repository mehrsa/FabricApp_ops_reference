# Contoso Operations

A React + Vite operations workspace built with Microsoft Fabric and Rayfin: shared analytics, customer orders, private documents, AI assistance, and application health.

<details>
<summary>Optional context: Contoso as example business </summary>

Contoso is the industrial-components supplier used in these exercises. Order coordinators manage customer orders, sales leads compare regional performance, and supply and dispatch teams review stock and depot reports. These are business perspectives, not extra application roles: the signed roles are `operator` and `admin`.

Orders and analytics use separate datasets; documents stay private; assistants provide read-only answers. Each exercise includes its own scenario and prerequisites, so you can go directly to the feature you want to learn.

</details>

**Business data is synthetic. Application telemetry is real.** Repository access does not grant cloud or source permissions.

## On this page

[Prerequisites](#prerequisites) · [Deploy and open the app](#deploy-and-open-the-app) · [Run locally](#run-locally) · [Learn the features](#learn-the-features) · [Troubleshooting and cleanup](#troubleshooting-and-cleanup)

## Prerequisites

| Requirement | Why you need it |
| --- | --- |
| Node.js 24, npm, and Python 3 | Build the app and run the existing tests, including ingestion tests |
| PowerShell 5.1+ or 7, Azure CLI, and Rayfin sign-in | Run the deployment wrapper against your intended tenant |
| Access to the approved Microsoft npm package feed | Restore the pinned SDK dependencies; never commit registry credentials |
| A Fabric-capacity-backed workspace with the required features enabled | Fabric Apps, SQL Database, Warehouse, Lakehouse, semantic models, OneLake, dynamic claims, and Observability |


See [detailed prerequisites](docs/deployment-reference.md#prerequisites) for tenant scopes and permission boundaries. If Storage or another required service is unavailable in your environment, resolve that prerequisite rather than substituting another backend.

## Deploy and open the app

Run commands from the repository root. Use an explicit workspace GUID; review the target before any remote write.

```powershell
npm ci
az login
npx rayfin login

# Read-only plan: confirm the workspace and resources.
.\scripts\deploy.ps1 -WorkspaceId '<your-workspace-guid>'
```

**Workspace-local by default:** setup creates/reuses the Fabric demo sources and Health reporting resources in the workspace you select. All source IDs, including the Health SQL endpoint and Fabric IQ model, come from ignored provisioning bindings; no source-code ID edits are needed. Clear any `HUB_*` shell overrides before applying. Keep protected hosting and the authentication gate intact.

After reviewing and approving the target:

```powershell
# Creates/seeds workspace-local workloads, validates, publishes, and starts reporting.
.\scripts\deploy.ps1 -WorkspaceId '<your-workspace-guid>' -Apply
```

The wrapper provisions the four business analytics workloads and prepares the dedicated Observability Lakehouse's reporting tables before deployment. It verifies source bindings, runs static checks, previews and deploys to the exact target, then configures the ingestion notebook and schedule for that deployed app. Health uses the local SQL endpoint; Fabric IQ uses the same local model as the revenue panel. Existing reporting data is preserved on repeat runs.

It does not configure Foundry secrets or grant your administrator role. Foundry is an optional, explicitly configured external Azure OpenAI resource, not a Fabric workload inherited from another workspace.

1. Open the protected hosting URL or Fabric app link printed by the CLI and sign in.
2. Confirm all four panels on **Operating picture** settle without configuration or permission errors.
3. Open **Order workbench** and select **Initialize my orders** to create a personal eight-order sample portfolio.
4. Create a disposable order, reload, and confirm it remains. Then follow the [full validation checklist](docs/validation.md).

Foundry shows **Configuration needed** until configured. Administration requires a signed administrator entitlement. Reporting is included in setup, but genuine telemetry may take time to arrive; empty reports are not fabricated health results. Complete the [Observability exercise](docs/observability.md#exercise-follow-a-deliberate-signal) to verify collection and ingestion.

For individual deployment stages or macOS/Linux instructions, use the [deployment reference](docs/deployment-reference.md#deploy-all-workloads-and-the-app).

## Run locally

After selecting a provisioned backend and signing in:

```powershell
npm run validate:workspace -- --workspace-id '<your-workspace-guid>'
npm run dev -- --workspace-id '<your-workspace-guid>'
```

Open the URL printed by the dev command. Local development uses CLI-backed authentication and remote Fabric services; it is not an offline demo. Enabled services can be applied by the development workflow, so use an approved development workspace.

When switching workspaces, run the full setup for the new target first. Reusing only an old compiled frontend does not retarget its Fabric IQ model; a runtime workspace mismatch is rejected rather than querying the previous model.

Run `npm run typecheck` separately from `npm run build`: the frontend build uses `--noCheck` and does not establish type safety. Local success does not prove hosted or embedded sign-in works.

## Learn the features

Choose any feature guide: each exercise supplies its own business context, setup requirements, and expected result. Architecture is an optional overview; administrator setup is a prerequisite for the in-app health exercise.

| Guide | What you will learn | Hands-on exercise |
| --- | --- | --- |
| [Architecture and authentication](docs/architecture.md) | App layout, sign-in, service routes, and trust boundaries | Trace a screen to its service and authorization policy |
| [Analytics and connectors](docs/analytics.md) | Power BI DAX, Warehouse, Lakehouse SQL, and separate inventory SQL | Compare governed revenue and inspect source-backed tables |
| [Orders and persistent data](docs/orders.md) | App-owned CRUD and owner/admin row policies | Create, reload, edit, and delete a disposable order |
| [Private document storage](docs/storage.md) | Owner-only OneLake-backed upload/download/list/delete | Round-trip a harmless file and compare its bytes |
| [Administration and dynamic claims](docs/administration.md) | Trusted Memberships lookup and signed `appRole` | Grant a test administrator, refresh sign-in, compare access |
| [AI assistant: Foundry and Fabric IQ](docs/assistant.md) | Two distinct sources, configurations, and permission models | Ask grounded questions and test provider isolation |
| [Observability and health reports](docs/observability.md) | Rayfin collection, telemetry types, Fabric ingestion, and reporting gaps | Verify a deliberate event from collection to stored reporting |
| [Validation and troubleshooting](docs/validation.md) | Static checks, real browser behavior, persistence, and cleanup | Complete the deployment acceptance checklist |

For exact operational commands and recovery details, use the [deployment and operations reference](docs/deployment-reference.md).

The product's display name is **Contoso Operations**. Existing deployment IDs, `FabricOps*` resource names, and telemetry service identifiers remain unchanged so this branding update does not recreate resources or split telemetry history.

## Troubleshooting and cleanup

If a panel fails, inspect its actual configuration and permissions; do not replace the source with sample rows. Keep ignored `.provisioning` state when resuming interrupted provisioning, and do not approve destructive migrations without reviewing them.

See [Lakehouse attachment recovery and repeatability](docs/deployment-reference.md#repeatability-and-safety), [feature-specific troubleshooting](docs/validation.md#troubleshooting), and [safe cleanup](docs/validation.md#cleanup).
