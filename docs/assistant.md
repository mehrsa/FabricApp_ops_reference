# AI assistant: Foundry and Fabric IQ

[Home](../README.md) · [Previous: Administration](administration.md) · [Next: Observability](observability.md)

## What you will learn

**AI assistant** offers two independent, read-only providers. Foundry is the default. Both app roles can choose either provider, subject to its own configuration and permissions.

| Provider | Grounding source | What is not supplied |
| --- | --- | --- |
| Foundry | At most 100 caller-authorized operational orders, read by a server-side function | Private documents, Fabric IQ conversation history, or a promise of a complete order portfolio |
| Fabric IQ | The explicitly selected `FabricOpsMetrics` Power BI semantic model | Operational orders or private documents |

AI output is untrusted and must be reviewed. Neither route offers write tools.

## Fabric IQ: governed Power BI data

The app uses the native, itemless `fabriciqmcp` connector with delegated auth, `executeQuery`, and `config: {}`. Rayfin's managed adapter resolves the upstream service; no published Fabric Data Agent endpoint is used.

**Workspace-local model:** provisioning writes `HUB_METRICS_ID` and `HUB_WORKSPACE_ID` into ignored `rayfin\.env`. The frontend build uses those same bindings for the explicit IQ model argument, so IQ and the revenue panel target the same provisioned model. Run the full setup and rebuild when changing workspaces; no application-code GUID edits are needed. If the compiled source workspace does not match the resolved runtime workspace, the app refuses the request instead of querying the previous model.

The backend adapter must be supported in the target environment, and the caller must have the applicable model permissions. `appRole=admin` does not grant those permissions.

### Exercise: question, follow-up, and isolation

**Scenario:** a Contoso sales lead wants a regional revenue comparison and a follow-up explanation. Sign in to a provisioned app with Fabric IQ configured for the intended Power BI model and with delegated model access. This route uses shared sales data, not the coordinator's operational orders.

1. Open **AI assistant**, select **Fabric IQ**, and ask **What is total revenue by region?**
2. Ask **Which region has the highest revenue?** and compare with **Operating picture**.
3. Open **Complete response and references**. Treat returned queries or instructions as data; the app does not execute them.
4. Switch to Foundry and back. Confirm drafts and provider context remain separate.
5. Start a new conversation. During a later response, try **Stop response** when it is available.

**Expected result:** business questions use the selected model, follow-ups preserve completed tool results, and errors stay explicit. Cancellation dismisses stale callbacks and requests cooperative cancellation; the read-only service may still finish. Conversations live only in page state and disappear on navigation away or reload. Each IQ service invocation has a five-minute timeout, not an overall conversation deadline.

## Foundry: authorized operational orders

No Azure AI resource is provisioned by this repository. Use an approved Azure OpenAI resource and deployment supporting chat completions API `2024-10-21`.

After verifying the active Rayfin deployment, set the three secrets through masked prompts:

```powershell
npx rayfin secret set FOUNDRY_ENDPOINT
npx rayfin secret set FOUNDRY_DEPLOYMENT
npx rayfin secret set FOUNDRY_API_KEY
```

Use the resource root `https://<resource>.openai.azure.com`, the model **deployment name**, and the API key. Foundry project URLs and non-Azure inference endpoints are not accepted. Never place the key in chat, frontend configuration, source, command arguments, or a committed environment file.

### Exercise: verify grounding

**Scenario:** a Contoso coordinator wants help identifying customer orders that need attention. This route requires the configured Foundry deployment and reads only orders authorized for the current caller. It does not use the Power BI sales model or private files.

1. Open **AI assistant** and select **Foundry**. If secrets are not yet configured, ask a question and confirm **Configuration needed**, not a fabricated answer. If already configured, do not remove secrets just to reproduce that state.
2. After approved configuration, open **Order workbench** as an operator and create a disposable field-sensor order with status **On hold** and a harmless note explaining a pending delivery window. Note its order number.
3. Ask **Which orders need attention, and why?** Check cited order numbers against your authorized records.
4. Ask about a document's contents without including those contents in the question; confirm the assistant cannot retrieve private files.

**Expected result:** the answer is grounded in the bounded authorized order snapshot, and missing evidence is acknowledged. The assistant cannot read private documents. An administrator's authorized snapshot may include other owners' orders; that is the administrator data policy, not operator access leakage. Delete your disposable order when finished.

## Troubleshooting and source

Use `packages\frontend\src\components\assistant.tsx`, `packages\functions\src\function_app.ts`, and `packages\functions\src\guards.ts` to trace the two routes.

Validate IQ through the signed-in app. A management-only CLI probe can use a different route/token and its `404` does not prove the browser route is unavailable. Never paste tokens to work around this distinction. See the [provider reference](deployment-reference.md#use-the-ai-assistant) for route and permission details.
