# Validation, troubleshooting, and cleanup

[Home](../README.md) · [Previous: Observability](observability.md) · [Deployment reference](deployment-reference.md)

## Static checks

Run from the repository root, **serially**. Typecheck and build share TypeScript outputs; the frontend build alone does not establish type safety.

```powershell
npm run typecheck
npm run build
npm run lint
npm test
npm run validate:functions
npm run validate:visual
```

`npm test` includes the existing Python ingestion tests. Static checks validate contracts and implementation, not live authentication, permission enforcement, ingestion, or visual layout.

## Exercise: complete the acceptance checklist

**Scenario:** you are preparing Contoso Operations for a team handoff and need to verify the whole workspace, not just its build. Start with the intended provisioned deployment, configured source access, and approved operator/admin test accounts. Foundry and health checks require their respective setup guides; record any unavailable prerequisite as untested rather than passed.

Use disposable sample records/files. The checklist is independent of the order in which you explored the feature exercises.

| Check | Expected result |
| --- | --- |
| Clean-browser protected hosting, sign-in, and reload | Authentication gates app content; the restored session does not show stale-user content |
| Fabric portal embedding and local sign-in | Each supported entry path works independently; local success does not replace hosted/embedded checks |
| Four business analytics panels | Real source reads settle, formatting is correct, and provisioned demo values match their sources |
| Workspace isolation | Binding validation passes for the selected workspace; all five source connectors, IQ model, notebook defaults/endpoints, and served runtime configuration identify that deployment, not an earlier workspace |
| Mobile/desktop, keyboard, and light/dark mode | Usable layout, readable charts/tables, visible focus, and no app console errors |
| Order create/reload/update/reload/delete/reload | Persistence follows every operation |
| Operator access across two real users | Backend denies cross-owner reads/updates/deletes, forged-owner creates, and membership writes |
| Administrator access | Signed role permits cross-owner order read/update/delete, but create still requires current caller ownership |
| File upload/reload/download/byte comparison/delete/reload | Durable exact-byte round trip; other users and admins cannot list/download/delete the owner's files |
| Foundry before/after approved secret configuration | Explicit configuration-needed state, then a reviewed authorized-order answer; no invented fallback |
| Fabric IQ question, follow-up, provider switch, reset, and stop | Model-grounded response, isolated provider context, explicit permission errors, and no execution of returned content |
| Telemetry emission and ingestion | Deliberate signal is queryable in the app-allocated resource; export success alone is insufficient |
| Notebook and stored reports | Successful ingestion, advancing checkpoint, verified schedule, and a report consistent with stored data |
| Health permission and stale/empty states | Operator backend access is denied; stale/missing/empty snapshots do not imply healthy uptime |

For backend permission checks, use the existing authenticated typed client and approved test-account sessions. UI visibility alone is not proof. Never log or paste access tokens to perform a test.

Record the deployment, UTC test window, actual results, and any untested paths in your own validation record. Earlier [historical checks](deployment-reference.md#historical-deployment-verification) are not acceptance evidence for a changed app or workspace.

## Troubleshooting

| Symptom | First checks |
| --- | --- |
| Package restore fails | Approved package feed access and pinned dependencies; do not substitute SDK versions |
| Claims unavailable | Dynamic claims support, deployed trusted provider, `WithSql` access, and unambiguous Memberships |
| Lakehouse source attachment fails | Correct SQL endpoint binding, readiness, and source permissions; follow the [recovery procedure](deployment-reference.md#repeatability-and-safety) |
| Semantic-model or IQ permission error | Correct provisioned model and delegated caller permissions, not just the app role |
| Workspace binding error | Clear `HUB_*` shell overrides, provision/prepare the explicit target, validate bindings, and rebuild; never copy another workspace's generated files |
| Foundry configuration needed | Three server-side secrets and compatible Azure OpenAI deployment |
| Storage unavailable | Target environment support; do not build another upload backend |
| Health unavailable | Admin claim, local `HUB_HEALTH_ENDPOINT_ID`, SQL endpoint readiness/access, and prepared tables; rerun full setup for the intended workspace rather than editing literal IDs |
| Health empty or stale | Browser configuration/export, app-resource query access, notebook execution, checkpoint, and schedule expiry |
| Deployment requests a destructive migration | Stop and review affected data; the wrapper does not approve data loss |

Do not assume every attachment error is transient. Preserve saved provisioning state and diagnostic activity IDs, and retry only the documented readiness condition.

## Cleanup

Delete only disposable exercise orders/files through their owning UI after verification.

For cloud teardown, review `.provisioning` state and the Rayfin deployment registry. Identify the exact app and owned demo item GUIDs in Fabric before removal. The app-managed operational database has its own lifecycle; review it before deleting the app.

Observability adds a dedicated Lakehouse, notebook, and schedule. Review their ownership and retention requirements before stopping the schedule or removing resources. Deleting local files does not remove cloud resources. Disabling and deploying Rayfin telemetry deletes its allocated Application Insights resource and access to historical telemetry; obtain explicit approval.

Never delete the workspace, capacity, or unrelated items as part of this exercise.
