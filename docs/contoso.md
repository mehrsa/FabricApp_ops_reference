# Meet Contoso Operations

[Home](../README.md) · [Next: Architecture and authentication](architecture.md)

## The fictional company

In this demonstration, **Contoso** supplies field sensors, control panels, gateways, and power modules to industrial customers across four regions: North, South, East, and West.

Customers need the right component, a clear order status, and dependable delivery coordination. Contoso's teams need different views of that work: a coordinator's customer orders, a sales lead's regional results, a planner's stock levels, and a dispatch team's depot performance.

This is a teaching scenario, not a claim about a real company's operations. Business records are synthetic, while the connected services, persistence, permissions, and collected application telemetry are real.

## What each team can do

| Team perspective | App feature | What it actually does |
| --- | --- | --- |
| Order coordinator | Order workbench | Create customer orders, edit status/notes, and delete authorized records; changes persist in app-managed SQL |
| Sales lead | Revenue by region | Compare governed Power BI revenue, order counts, and average order value |
| Business planner | Annual operating picture | Review monthly regional sales from the Warehouse |
| Dispatch team | Fulfillment pulse | Inspect reported depot on-time performance and exceptions from the Lakehouse SQL endpoint |
| Supply planner | Inventory watch | Compare component availability with reorder levels in a separate SQL database |
| Individual coordinator | Document locker | Store, retrieve, and delete private OneLake-backed documents |
| Coordinator or sales lead | AI assistant | Choose Foundry for authorized order questions or Fabric IQ for the selected Power BI model |
| App administrator | Administration | Inspect real application-health snapshots and the signed role behind access |

These are **business perspectives**, not additional implemented app roles. The two signed roles are `operator` and `admin`; delegated source permissions still apply separately.

## What the demonstration does not do

Orders and analytics are independent datasets. Creating an order does not recalculate the sales model, decrement stock, or update depot statistics. Inventory and fulfillment are read-only reports, not purchasing, reservations, live shipment tracking, or dispatch automation.

Documents are personal files, not relational order attachments, and neither assistant receives their contents. AI responses are read-only suggestions to review; the app does not execute returned queries or take operational actions.

Application health describes collected software telemetry, not warehouse productivity or proven uptime. Missing data is a collection gap to investigate, not a green health verdict.

## Exercise: an order coordinator's first day

Use disposable synthetic records and a harmless test file.

1. Open **Operating picture**. Review regional sales, monthly revenue, depot exceptions, and reorder indicators as background context, not live transactional updates.
2. Open **Order workbench**. Create a training customer order for a field sensor, reload, then save an **On hold** status and a training note.
3. Open **Document locker**. Upload a small training instruction file, reload, download it, and compare bytes. It stays private and is not attached to the order.
4. Select Foundry in **AI assistant** and ask which authorized orders need attention. If secrets are not configured, expect **Configuration needed**. When configured, compare the answer's citations with the authorized records.
5. Select Fabric IQ and ask about revenue by region. This uses the Power BI model, not the order you just created.
6. Revisit **Operating picture** and confirm the order edit did not change those source datasets. Delete your disposable order and file when finished.

**Expected result:** the workflow explains why Contoso needs both shared reporting and private operational work, while keeping the data and permission boundaries honest.

## Go deeper

[Analytics](analytics.md) · [Orders](orders.md) · [Storage](storage.md) · [Administration](administration.md) · [AI assistant](assistant.md) · [Observability](observability.md) · [Validation](validation.md)

The display name changed to **Contoso Operations**. Existing `FabricOps*` source names, `fabric-operations-hub` deployment identity, and telemetry service names are technical compatibility identifiers, not additional companies or newly provisioned resources.
