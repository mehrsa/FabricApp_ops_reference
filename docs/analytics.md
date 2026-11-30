# Analytics and connectors

[Home](../README.md) · [Previous: Architecture](architecture.md) · [Next: Orders](orders.md)

## What you will learn

**Operating picture** reads existing Fabric sources, rather than storing its charts in the operational order database. All business values come from provisioned synthetic datasets, not fallback rows invented when a query fails.

## Four sources, four panels

| Panel | Source and connector | Implementation |
| --- | --- | --- |
| Revenue by region | `FabricOpsMetrics`, delegated semantic-model connector | DAX uses Total Revenue, Total Orders, and Average order value |
| Annual operating picture | `FabricOpsWarehouse`, application-auth Warehouse connector | Reads 48 monthly/regional `MonthlySales` records and groups by month in TypeScript |
| Fulfillment pulse | `FabricOpsLakehouse` SQL analytics endpoint | Reads a Delta-backed `Fulfillment` table with 12 depots; not Lakehouse files |
| Inventory watch | `FabricOpsInventory`, separate SQL Database connector | Reads 16 inventory records and compares availability with reorder level |

These panels load independently. Their charts/tables use React, HTML, and CSS, with an accessible monthly revenue table. The health report's Fabric visuals components are a separate implementation.

The Warehouse and business Lakehouse entities are deliberately keyless and read-only because discovered metadata did not report primary keys. No unobserved relationships were invented.

## Source bindings and permissions

Provisioning writes the required `${HUB_*}` bindings into ignored `rayfin\.env` for the explicitly selected workspace. Clear `HUB_*` shell overrides before provisioning; the scripts reject them before remote writes. Run `npm run validate:workspace -- --workspace-id <GUID>` to check the bindings before deployment or local development. Unset or mismatched bindings fail closed. Fabric IQ uses the same provisioned model binding as the revenue panel; Health has its own local reporting endpoint.

Delegated semantic-model access requires the caller's applicable source permissions. An app administrator claim does not grant Power BI permissions. Do not rerun connector authoring commands over the existing schemas merely to change a binding.

Read `packages\frontend\src\components\overview.tsx`, `packages\frontend\src\queries\overview.dax`, and `rayfin\connectors` to follow each query.

## Exercise: compare source-backed results

**Scenario:** you are reviewing Contoso's regional sales, depot performance, and component stock before planning the day. Sign in to a provisioned app with the four analytics connectors configured and the required source permissions. These reports are separate from customer orders.

1. Open **Operating picture** and wait for all four panels to settle.
2. For the unchanged provisioned demo dataset, check that East regional revenue is **$787,800**. Compare the DAX file and provisioning data rather than treating this as a universal business value.
3. Expand the monthly chart's **Accessible data table** and compare a row with its bar label.
4. Inspect a fulfillment depot and an inventory row marked **Reorder**.
5. Create an operational order using the [Orders guide](orders.md), then revisit this screen.

**Expected result:** the new operational order does not change these shared analytics sources. Currency, order counts, percentages, and reorder labels remain source-backed. Configuration/permission failures are visible errors, not fabricated zeros.

## Troubleshooting

A Lakehouse item ID is not its SQL analytics endpoint ID. If attachment fails, use the [bounded readiness and retry procedure](deployment-reference.md#repeatability-and-safety). For semantic-model errors, verify the intended model and delegated permissions before changing the query.
