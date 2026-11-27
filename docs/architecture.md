# Architecture and authentication

[Home](../README.md) · [Next: Analytics](analytics.md)

## What you will learn

The app is a protected React frontend with several independent service routes. Authentication is required before app content renders; backend authorization remains necessary even when the navigation hides a screen.

## Follow a request

| Experience | Route | Authorization boundary |
| --- | --- | --- |
| Orders | Typed data client to app-managed SQL through the data API | Caller owns the row, or has signed admin read/update/delete rights |
| Business analytics | Native connectors to four distinct Fabric sources | Authenticated app access plus connector/source permissions |
| Documents | Storage client to workload-managed OneLake | Owner-only, including for administrators |
| Foundry assistant | Server-side function reads authorized orders, then calls Azure OpenAI | Caller-scoped data access; secrets stay server-side |
| Fabric IQ assistant | Managed `fabriciqmcp` connector to the selected Power BI model | Delegated model access, distinct from order ownership |
| Health reports | Health SQL analytics connector to a dedicated telemetry Lakehouse | Signed admin claim plus connector/source access |

The app's **Architecture** screen contains an expandable SVG diagram. The [deployment reference](deployment-reference.md#architecture) also includes a Mermaid diagram of the business-service routes. Telemetry adds this separate route:

```mermaid
flowchart LR
  Browser["Browser page views and explicit health events"] --> Insights["App-allocated Application Insights"]
  Functions["Deployed functions telemetry destination"] --> Insights
  Insights --> Notebook["Scheduled authenticated ingestion notebook"]
  Notebook --> Lakehouse["Dedicated observability Lakehouse"]
  Lakehouse --> Endpoint["SQL analytics endpoint"]
  Endpoint --> Admin["Administration health reports"]
```

## Sign-in and roles

The existing auth bootstrap, provider, and `AuthGate` support protected hosting and Fabric portal sign-in. Local development uses CLI-backed sign-in. Password authentication is disabled.

The trusted auth-claims function reads `Memberships` with parameterized SQL. New users default to `operator`; the browser cannot write its own entitlement. A signed claim drives both the app navigation and data permissions. Refresh sign-in after a role change; previously issued access tokens remain valid until expiry.

## Where to read the code

| Area | Repository path |
| --- | --- |
| Frontend startup and auth gate | `packages\frontend\src\main.tsx`, `packages\frontend\src\Root.tsx` |
| Composed service client | `packages\frontend\src\lib\rayfin-client.ts` |
| App-owned entities and browser-safe contracts | `packages\data\src`, `packages\shared\src` |
| Trusted functions and claims lookup | `packages\functions\src\function_app.ts` |
| Storage folders | `packages\storage\rayfin\storage` |
| Service configuration and connector schemas | `rayfin\rayfin.yml`, `rayfin\connectors` |

## Exercise: identify the boundary

**Scenario:** you are onboarding to Contoso's operations workspace and need to distinguish customer orders, shared business reports, private files, and AI data access. Use a provisioned app with an operator account; you do not need to create records for this exercise.

1. Sign in as an operator and open **Feature map** and **Architecture**.
2. Trace **Order workbench**, **Document locker**, and both assistant providers to their distinct services.
3. Sign out and open the protected hosting URL in a clean browser.

**Expected result:** you cannot view app content before authentication. Orders are not the shared analytics dataset, Fabric IQ does not receive your orders or files, and an administrator's document access is still owner-only. Hiding a button alone is not a backend access-control test; use the [validation checklist](validation.md).
