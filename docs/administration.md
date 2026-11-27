# Administration and dynamic claims

[Home](../README.md) · [Previous: Storage](storage.md) · [Next: Assistant](assistant.md)

## What you will learn

The **Administration** view is enabled by a signed `appRole` claim, not a local toggle. A trusted server-side auth-claims function looks up `Memberships` using parameterized SQL. New users default to `operator`, and browser clients cannot promote themselves.

## Bootstrap a test administrator

**Scenario:** an approved Contoso supervisor needs to oversee orders across coordinators and inspect application health. Grant the existing `admin` role through the trusted entitlement lookup, not a browser toggle. This exercise changes an entitlement; use a provisioned app, an approved test account, and a trusted SQL-authorized operator.

1. Sign in and copy the actual **Rayfin subject** shown on **Feature map**. Do not substitute an email or assume it is the Entra object ID.
2. Identify the app's **app-managed SQL Database** item GUID in Fabric. It is not `FabricOpsInventory`.
3. From the repository root, preview the entitlement change:

```powershell
npm run role -- --workspace-id '<GUID>' --database-id '<app-sql-item-GUID>' --user-id '<Rayfin-subject>' --role admin
```

After verifying the account and target, explicitly apply:

```powershell
npm run role -- --workspace-id '<GUID>' --database-id '<app-sql-item-GUID>' --user-id '<Rayfin-subject>' --role admin --apply
```

The script creates a unique membership-user index and upserts the entitlement. Ambiguous membership rows cause claim issuance to fail closed.

## Exercise: refresh and compare access

**Scenario:** the supervisor's entitlement has just changed, but their existing access token still carries the old claim. Complete the approved bootstrap above, then compare access using two test users' disposable orders.

1. Sign out and back in after the approved change.
2. Confirm the **Administrator** indicator and **Administration** navigation appear.
3. Compare cross-owner order access using disposable test records.
4. Confirm documents remain owner-only.
5. When finished, preview and apply the same role command with `--role operator`, then refresh sign-in.

**Expected result:** role-dependent access follows the new signed session, not browser state. Old access tokens remain valid until expiry; demotion is not immediate revocation.

Health reports also need the [Observability setup](observability.md). An empty or failed report is not proof that the admin role failed, and the role does not grant delegated Power BI permissions.

## Security boundaries

Do not make ordinary app users workspace administrators or grant direct SQL access just to open a screen. Privileged SQL users can bypass app-level policies. Read `scripts\set-role.mjs`, `packages\functions\src\function_app.ts`, and the entity/connector policies to understand the complete enforcement path.
