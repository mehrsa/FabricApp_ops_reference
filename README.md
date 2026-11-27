# Contoso Operations

A React + Vite app for **fictional Contoso**, an industrial-components supplier, demonstrating Microsoft Fabric and Rayfin through practical business workflows.

## Meet Contoso

In this demonstration, Contoso supplies **field sensors, control panels, gateways, and power modules** to industrial customers across North, South, East, and West regions. Its order coordinators keep customer work moving, sales leads review regional performance, and supply and dispatch teams inspect component stock and depot reports.

The app brings those perspectives together without pretending to be a complete ERP system. You can manage authorized orders, keep private documents, review shared analytics, ask a read-only assistant, and inspect application health as an administrator. It does not reserve inventory, dispatch shipments, link files to orders, or automatically synchronize operational edits into the analytical datasets.

Read [Contoso's story and feature walkthrough](docs/contoso.md) for the teams, workflows, and a guided first-day exercise.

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
| Provisioning and source permissions | Create/seed the demo items, access SQL and OneLake, execute semantic-model queries, and use the managed Fabric IQ adapter |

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

**Before applying:** this checkout contains deployment-specific values. Review `metricsArtifactId` in `packages\frontend\src\components\assistant.tsx` for Fabric IQ and the `health` connector workspace/SQL endpoint IDs in `rayfin\rayfin.yml`. Provisioning updates the main `${HUB_*}` connector bindings, not those literal values. Follow the [assistant](docs/assistant.md#fabric-iq-governed-power-bi-data) and [observability](docs/observability.md#configure-the-fabric-reporting-layer) guides to bind them to your intended sources. Keep protected hosting and the authentication gate intact.

After reviewing and approving the target:

```powershell
# Creates/seeds demo workloads, validates, and publishes.
.\scripts\deploy.ps1 -WorkspaceId '<your-workspace-guid>' -Apply
```

The wrapper provisions the four business analytics workloads, writes ignored source bindings, runs static checks, previews the exact target, deploys the app, and checks repeatable Storage apply. It does not configure Foundry secrets, grant your administrator role, or create the telemetry ingestion notebook.

1. Open the protected hosting URL or Fabric app link printed by the CLI and sign in.
2. Confirm all four panels on **Operating picture** settle without configuration or permission errors.
3. Open **Order workbench** and select **Initialize my orders** to create a personal eight-order sample portfolio.
4. Create a disposable order, reload, and confirm it remains. Then follow the [full validation checklist](docs/validation.md).

Foundry shows **Configuration needed** until configured. Administration requires a signed administrator entitlement, and health reports require the separate ingestion setup. These are explicit setup steps, not reasons to display invented results.

For individual deployment stages or macOS/Linux instructions, use the [deployment reference](docs/deployment-reference.md#deploy-all-workloads-and-the-app).

## Run locally

After selecting a provisioned backend and signing in:

```powershell
npm run dev -- --workspace-id '<your-workspace-guid>'
```

Open the URL printed by the dev command. Local development uses CLI-backed authentication and remote Fabric services; it is not an offline demo. Enabled services can be applied by the development workflow, so use an approved development workspace.

Run `npm run typecheck` separately from `npm run build`: the frontend build uses `--noCheck` and does not establish type safety. Local success does not prove hosted or embedded sign-in works.

## Learn the features

Each guide explains the implementation, names its limits, and includes an exercise with an expected result. Start with architecture, then choose a feature; administrator setup is a prerequisite for the in-app health exercise.

| Guide | What you will learn | Hands-on exercise |
| --- | --- | --- |
| [Contoso's story and workflow](docs/contoso.md) | The fictional company, team responsibilities, and feature boundaries | Walk through an order coordinator's day |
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
