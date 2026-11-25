# Fabric Operations Hub

A working Rayfin 2.0.1 / Microsoft Fabric showcase: analytics plus an operational order workbench, private documents, custom-role administration, and a server-side Azure OpenAI assistant. All business records are explicitly synthetic.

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
| AI assistant | Rayfin Function calls Azure OpenAI; grounding comes only from the caller-authorized operational records |

Each screen labels its underlying feature. Charts and tables use React/HTML/CSS, not the optional Fabric visuals packages. Eventhouse and Data Agent are intentionally excluded: both roles use Foundry only.

## Prerequisites

- Node.js 24 and npm; PowerShell 5.1+ or PowerShell 7 for the deployment wrapper.
- Azure CLI signed into the intended tenant (`az login`) and Rayfin signed into that same tenant (`npx rayfin login`).
- Access to the approved package registry for the pinned Microsoft SDK packages. Authenticate through your organization's registry tooling; never commit registry credentials.
- A Fabric-capacity-backed workspace with Fabric Apps, SQL Database, Warehouse, Lakehouse, semantic models, and OneLake available. The provisioning account needs permission to create/seed these items, direct SQL access, and OneLake write access.
- The target region must enable dynamic claims and the claims provider's `WithSql` access. Direct Entra exchanges additionally require the delegated `Item.Execute.All` scope; ordinary Azure CLI tokens may lack it.
- The semantic-model owner needs the tenant/capacity permissions for query execution. App users need item Execute access, and source permissions where delegated access requires them.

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

The wrapper provisions `FabricOpsWarehouse`, `FabricOpsLakehouse`, `FabricOpsInventory`, and `FabricOpsMetrics`; writes their bindings into ignored `rayfin\.env`; runs typecheck, build, lint, tests and pack validators; previews the exact workspace; and publishes using `rayfin up --json`. It checks every connector generation result and applies storage twice, requiring a no-change second apply. It never uses `--force` or silently reuses an unrecorded same-named app.

Warehouse, Lakehouse, and inventory must each report generation success. The semantic-model connector intentionally reports `skipped/non-graphql-connector` because it uses the native invocation route; verify it live through the dashboard before calling the deployment complete. The static visual validator has no Vega/DataGrid specs to inspect; actual HTML/CSS chart layout still requires browser checks.

The CLI prints a protected hosting URL and a Fabric app link. Sign in, open **Order workbench**, and select **Seed my demo orders** for a personal eight-order portfolio.

For macOS/Linux, run the underlying stages in the same order:

```text
npm run provision -- --workspace-id <GUID>
npm run provision -- --workspace-id <GUID> --apply
npm run typecheck
npm run build
npm run lint
npm test
npm run validate:functions
npm run validate:visual
npx rayfin up -n --workspace-id <GUID> --json
npx rayfin up --workspace-id <GUID> --json
npx rayfin up storage apply
npx rayfin up storage apply
```

### Repeatability and safety

Provisioning keeps IDs and completed seed markers in ignored `.provisioning\<workspace-guid>.json`. Re-running preserves existing operational edits and skips completed analytics seeds. A same-named analytical item is adopted only when its saved ID or the exact managed-description marker matches; unrelated items are refused. Keep this state when resuming an interrupted deployment. Recreated items receive fresh seed markers. Semantic-model data is embedded synthetic M data, so it has no external gateway or user-specific file dependency.

The Lakehouse SQL analytics endpoint provisions separately from the Lakehouse item. Before writing connector bindings, provisioning rereads its metadata and waits for a successful status and endpoint ID (up to 60 checks, 10 seconds apart). A failed status stops immediately. If an earlier checkout stopped with `Missing provisioned binding HUB_LAKEHOUSE_ENDPOINT_ID`, update the checkout and rerun the same `deploy.ps1` command with `-Apply`; do not delete the workloads or saved provisioning state. If readiness times out, check `FabricOpsLakehouse`'s SQL analytics endpoint in Fabric before retrying.

The endpoint can still need additional time before a connector can attach, even after its metadata reports successful provisioning. In testing, a Lakehouse connector failure with `400 Bad Request: Source attachment failed` succeeded on a later retry. The wrapper reports this as `Required connector lakehouse did not complete its generation path`; the rest of the app may already be deployed. Allow additional time, then run this from the same checkout:

```powershell
npx rayfin up connector apply --name lakehouse --verbose --json
```

After the connector succeeds, rerun the original `deploy.ps1` command with the same workspace GUID and `-Apply` to complete the remaining checks. Preserve the workloads and `.provisioning` state. If the attachment continues to fail, check the SQL analytics endpoint, source bindings, and permissions rather than assuming every attachment error is a readiness delay; retain the reported `RootActivityId` for service investigation.

`rayfin\rayfin.yml` uses required `${HUB_*}` bindings rather than this deployment's IDs. Provisioning updates those bindings without overwriting authored connector schemas. Unset bindings fail closed. Shell environment variables override `rayfin\.env`; clear stale `HUB_*` shell overrides before switching workspaces. Do not rerun `connector add --yes` over the authored entities.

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

## Connect your existing Foundry model later

No Azure AI resource is provisioned. Until configured, the assistant returns **Configuration needed**, not a fabricated answer.

After confirming the active Rayfin deployment, use masked prompts:

```powershell
npx rayfin secret set FOUNDRY_ENDPOINT
npx rayfin secret set FOUNDRY_DEPLOYMENT
npx rayfin secret set FOUNDRY_API_KEY
```

Use the Azure OpenAI resource root (for example `https://<resource>.openai.azure.com`), the **deployment name**, and its API key. The function uses the Azure OpenAI chat-completions API `2024-10-21`; the deployment must support that endpoint. Foundry project URLs and non-Azure inference endpoints are not accepted. Never paste the key into chat, frontend configuration, source files, command arguments, or a committed environment file.

The read-only assistant retrieves at most 100 caller-authorized orders, sends no files, cites order numbers, limits response size, rejects endpoint redirects, and has no write tools. Operational text is untrusted context, not a security instruction. Model output must still be reviewed. A real model answer cannot be verified until all three secrets are configured.

## Validate the actual deployment

Static gates do not prove browser behavior. After deployment:

1. In a clean browser, verify the protected hosting sign-in gate. Sign in and reload; verify the current user is restored without stale-user content.
2. Confirm all four analytics panels settle. Compare East revenue `$787,800` with the checked-in DAX query and provisioned demo rows. Check chart bars, currency, percentages, mobile layout, keyboard focus, and light/dark themes; inspect application console errors.
3. Create an order, reload, edit status/notes, reload, delete, reload. A regular user must not read/update/delete another owner's row, create a row for another owner, or write memberships. Verify administrator cross-owner access separately.
4. Upload a small test file, reload, list and download it, compare bytes, delete, and reload. Verify another real user cannot list/download/delete it; administrators do not bypass document ownership.
5. Before Foundry setup, confirm **Configuration needed**. After setup, verify a grounded answer in both roles without another user's operational context leaking.

### Current deployment verification

The requested workspace deployment passed typecheck, production build, lint, frontend tests, function contracts, and Foundry input/endpoint guard tests. Live SDK checks passed all four connectors, idempotent demo seeding, persistent operational CRUD across fresh authenticated sessions, exact-byte storage upload/download/delete, rejected forged-owner creation, rejected self-promotion, operator cross-owner denials, and administrator cross-owner operations. Storage apply reported no changes twice. Clean-browser protected hosting showed its Microsoft sign-in gate.

Authenticated visual/browser checks were explicitly deferred by the owner. Successful Foundry inference remains deferred until model secrets are supplied. Do not interpret the service checks as proof of browser layout or a real model answer.

## Development and cleanup

`npm run dev -- --workspace-id <GUID>` runs the authenticated local frontend and functions against the selected backend. Run `npm run typecheck` separately from builds; the frontend production build uses `--noCheck`. Local development does not establish that deployed dynamic claims or hosting authentication work.

To clean up, review your saved provisioning state and Rayfin deployment registry, then delete only the app and demo item GUIDs owned by that deployment in Fabric. The operational SQL database belongs to the app: review its lifecycle before removal. Removing a local folder does not delete cloud items. Never delete the workspace, its capacity, or unrelated existing items.
