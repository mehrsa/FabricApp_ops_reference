# Orders and persistent data

[Home](../README.md) · [Previous: Analytics](analytics.md) · [Next: Storage](storage.md)

## What you will learn

**Order workbench** uses Rayfin's typed data client and an app-managed Fabric SQL Database. Records survive page reloads; browser memory and local storage are not the database.

## Behavior and policies

You can create orders, open them to edit status/notes, and delete with confirmation. The list uses 50-record cursor pages. **Initialize my orders** creates eight sample orders only when the caller's authorized read finds no existing order; it is not a reset or a top-up operation.

| Operation | Policy |
| --- | --- |
| Create | The current caller must be the owner, including administrators |
| Read, update, delete | Owner or signed `appRole=admin` |
| Write Memberships | Not permitted from the browser |

The rules in `packages\data\src\WorkOrder.ts` compile to data API database predicates. They are not client-side filters or a separately installed SQL Server security policy. Direct privileged SQL access bypasses them.

The UI edits only status and notes. Ownership is not immutable at the API level: an authorized direct client can transfer a row it can already update. Do not interpret the absence of an owner field in the form as a universal immutability guarantee.

Read `packages\frontend\src\components\orders.tsx` and `packages\functions\src\function_app.ts` for CRUD and seeding.

## Exercise: prove persistence

**Scenario:** as a Contoso order coordinator, record a customer request for a field sensor, then place it on hold while delivery details are confirmed. Sign in to the provisioned app and open **Order workbench**. Use only disposable sample records; this workflow does not reserve stock or dispatch a shipment.

1. Create an order with customer **Training customer**, a harmless product, a region, and a positive amount. Note its order number.
2. Reload the page and locate it.
3. Select **Open**, change status to **On hold**, add a training note, and save.
4. Reload and confirm both edits persisted.
5. Delete that order, confirm the prompt, and reload.

**Expected result:** creation and edits survive reload; the deleted order is absent. No analytical panel changes, because operational orders are a separate source.

## Exercise: compare two users

**Scenario:** two coordinators manage separate customer portfolios. You will check that the data API keeps those portfolios isolated, while an approved administrator can oversee orders across owners.

With two real test accounts and owner approval, create an order as user A, then sign in as operator B in a separate browser profile.

**Expected result:** B cannot read or operate on A's row. After the [trusted administrator setup](administration.md), an administrator can read/update/delete across owners, but cannot create with a forged owner. A hidden row in the UI is not sufficient evidence; verify backend denials as described in [Validation](validation.md).
