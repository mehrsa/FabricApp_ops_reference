import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

export const sourceBindings = {
  warehouse: 'HUB_WAREHOUSE_ID',
  lakehouse: 'HUB_LAKEHOUSE_ENDPOINT_ID',
  inventory: 'HUB_INVENTORY_ID',
  metrics: 'HUB_METRICS_ID',
  health: 'HUB_HEALTH_ENDPOINT_ID',
};
const keys = ['HUB_WORKSPACE_ID', ...Object.values(sourceBindings)];
const guid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;

export function assertWorkspaceId(workspaceId) {
  if (!guid.test(workspaceId || '')) throw new Error('Supply --workspace-id <GUID> for the explicitly selected workspace.');
}

export function assertNoBindingOverrides(environment = process.env) {
  for (const key of keys) {
    if (environment[key] !== undefined) throw new Error(`Remove the ${key} shell override before provisioning; source IDs are managed in rayfin/.env.`);
  }
}

export async function readWorkspaceBindings(envPath, environment = process.env) {
  let values = {};
  try { values = parseEnv(await readFile(envPath, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const key of keys) {
    if (environment[key] !== undefined && environment[key] !== values[key]) {
      throw new Error(`Remove the ${key} shell override; workspace bindings must come from rayfin/.env.`);
    }
  }
  return Object.fromEntries(keys.filter(key => values[key] !== undefined).map(key => [key, values[key]]));
}

export async function writeWorkspaceBindings(envPath, bindings, environment = process.env) {
  assertWorkspaceId(bindings.HUB_WORKSPACE_ID);
  let text = '';
  try { text = await readFile(envPath, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const old = parseEnv(text);
  const merged = old.HUB_WORKSPACE_ID?.toLowerCase() === bindings.HUB_WORKSPACE_ID.toLowerCase()
    ? { ...Object.fromEntries(keys.map(key => [key, old[key]])), ...bindings }
    : bindings;
  for (const key of keys) {
    const value = merged[key];
    if (value !== undefined && !guid.test(value)) throw new Error(`Missing or invalid provisioned binding ${key}.`);
    if (environment[key] !== undefined && environment[key] !== value) {
      throw new Error(`Remove the ${key} shell override before provisioning; it would override the selected workspace.`);
    }
  }
  const retained = text.split(/\r?\n/).filter(line => !keys.some(key => new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`).test(line)));
  const updated = keys.filter(key => merged[key] !== undefined).map(key => `${key}=${merged[key]}`);
  await writeFile(envPath, `${retained.join('\n').trimEnd()}\n${updated.join('\n')}\n`.trimStart());
}

export function validateWorkspaceBindings(workspaceId, bindings, connectors) {
  assertWorkspaceId(workspaceId);
  if (bindings.HUB_WORKSPACE_ID?.toLowerCase() !== workspaceId.toLowerCase()) {
    throw new Error('Source bindings do not belong to the explicitly selected workspace. Run provisioning for that workspace first.');
  }
  for (const [name, key] of Object.entries(sourceBindings)) {
    if (!guid.test(bindings[key] || '')) throw new Error(`Missing ${key}. Prepare all sources, including Observability, before deployment.`);
    const entries = connectors.filter(connector => connector.name === name);
    if (entries.length !== 1 || entries[0].config?.workspaceId !== '${HUB_WORKSPACE_ID}' || entries[0].config?.itemId !== `\${${key}}`) {
      throw new Error(`Connector ${name} must use the provisioned workspace and ${key}, not a literal or alternate target.`);
    }
  }
  const iq = connectors.filter(connector => connector.name === 'fabriciq');
  if (iq.length !== 1 || Object.keys(iq[0].config || {}).length !== 0 || connectors.length !== 6) {
    throw new Error('Review the connector declarations before deployment; Fabric IQ must remain itemless and all sources must be workspace-bound.');
  }
}

export function resolveObservabilityTarget(workspaceId, deployment, prepare = false, expectedAppId) {
  assertWorkspaceId(workspaceId);
  const matching = deployment?.fabricWorkspaceId?.toLowerCase() === workspaceId.toLowerCase();
  if (!prepare && (!matching || !guid.test(deployment?.rayfinItemId || '') || (expectedAppId && expectedAppId !== deployment.rayfinItemId))) {
    throw new Error('The active recorded app does not match the explicitly selected workspace/app. Deploy to that target before configuring ingestion.');
  }
  return matching ? deployment.rayfinItemId : undefined;
}
