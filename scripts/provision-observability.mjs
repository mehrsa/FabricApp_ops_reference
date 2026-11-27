import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getAuthenticatedToken } from '@microsoft/rayfin-cli/_internal/auth';
import { getRemoteTelemetryQueryUrl, getRemoteEndpoint, getActiveDeploymentEnvVars } from '../node_modules/@microsoft/rayfin-cli/dist/utils/remote-endpoint-utils.js';
import { waitForLakehouseSqlEndpoint } from './provision-lakehouse.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apply = process.argv.includes('--apply');
const deployment = getActiveDeploymentEnvVars();
if (!deployment?.fabricWorkspaceId || !deployment.rayfinItemId) throw new Error('Select and verify the intended recorded app deployment first.');
const workspaceId = deployment.fabricWorkspaceId;
const base = 'https://api.fabric.microsoft.com/v1';
const workspace = `${base}/workspaces/${workspaceId}`;
const description = `Fabric Operations Hub observability for ${deployment.rayfinItemId}. Managed by scripts/provision-observability.mjs.`;
const directory = path.join(root, '.provisioning');
const statePath = path.join(directory, `${workspaceId}-observability.json`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let state = {};
try { state = JSON.parse(await readFile(statePath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
if (state.appId && state.appId !== deployment.rayfinItemId) throw new Error('Saved observability state belongs to another app.');

async function request(url, method = 'GET', body) {
  if (new URL(url).origin !== new URL(base).origin) throw new Error('Unexpected Fabric API origin.');
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${(await getAuthenticatedToken()).token}`, 'Content-Type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(`${method} ${new URL(url).pathname}: HTTP ${response.status} (${payload.errorCode || 'request-failed'}).`);
  }
  if (response.status === 202) {
    const operationId = response.headers.get('x-ms-operation-id');
    const location = response.headers.get('location');
    let pending = operationId ? `${base}/operations/${encodeURIComponent(operationId)}` : location;
    if (!operationId && location && new URL(url).pathname.includes('/jobs/')) {
      const expected = new URL(url).pathname.replace(/\/jobs\/[^/]+\/instances$/, '/jobs/instances/');
      const returned = new URL(location);
      if (!returned.pathname.startsWith(expected) || !/^[0-9a-f-]{36}$/i.test(returned.pathname.slice(expected.length))) {
        throw new Error('Unexpected notebook job status path.');
      }
      pending = `${new URL(base).origin}${returned.pathname}`;
    }
    return {
      pending,
      retryAfter: Number(response.headers.get('retry-after')) || 30,
    };
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
async function complete(result) {
  if (!result?.pending) return result;
  for (let attempt = 0; attempt < 120; attempt++) {
    await sleep(result.retryAfter * 1000);
    const operation = await request(result.pending);
    if (operation.status === 'Succeeded') return request(`${result.pending}/result`);
    if (['Failed', 'Cancelled'].includes(operation.status)) throw new Error(`Fabric operation ${operation.status}: ${operation.error?.errorCode || 'operation-failed'}.`);
  }
  throw new Error('Fabric operation is still pending. Inspect the saved resources before retrying.');
}
async function items() {
  const values = [];
  let url = `${workspace}/items`;
  while (url) {
    const page = await request(url);
    values.push(...page.value);
    url = page.continuationUri;
  }
  return values;
}
async function save() {
  await mkdir(directory, { recursive: true });
  state.appId = deployment.rayfinItemId;
  await writeFile(statePath, JSON.stringify(state, null, 2));
}
async function ensure(name, type, collection, extra = {}) {
  const matches = (await items()).filter(item => item.displayName === name && item.type === type);
  if (matches.length > 1) throw new Error(`Multiple ${name} items exist.`);
  if (matches[0] && matches[0].description !== description) throw new Error(`${name} exists but is not owned by this app's observability setup.`);
  if (matches[0]) return matches[0];
  const result = await complete(await request(`${workspace}/${collection}`, 'POST', { displayName: name, description, ...extra }));
  const item = result?.id ? result : (await items()).find(value => value.displayName === name && value.type === type);
  if (!item) throw new Error(`${name} is not discoverable after creation.`);
  return item;
}

const verified = await request(workspace);
console.log(`Target: ${verified.displayName} (${workspaceId}), app ${deployment.rayfinItemId}`);
console.log('Plan: dedicated FabricOpsObservability Lakehouse; FabricOpsTelemetryIngestion notebook; 15-minute schedule after a verified first run. Sanitized records retained for 30 days; 24-hour reports.');
if (!apply) process.exit(0);
const lakehouse = await ensure('FabricOpsObservability', 'Lakehouse', 'lakehouses');
state.lakehouseId = lakehouse.id;
await save();
const sqlEndpointId = await waitForLakehouseSqlEndpoint(() => request(`${workspace}/lakehouses/${lakehouse.id}`));
state.sqlEndpointId = sqlEndpointId;
await save();
const source = await readFile(path.join(root, 'scripts', 'telemetry-ingestion.py'), 'utf8');
const settings = {
  APP_ID: deployment.rayfinItemId,
  QUERY_URL: getRemoteTelemetryQueryUrl(),
  PROBE_URL: `${getRemoteEndpoint()}/__private/publishable-key`,
  LAKEHOUSE_PATH: `abfss://${workspaceId}@onelake.dfs.fabric.microsoft.com/${lakehouse.id}`,
};
const configuration = Object.entries(settings).map(([key, value]) => `${key} = ${JSON.stringify(value)}`).join('\n');
const notebook = {
  nbformat: 4, nbformat_minor: 5,
  metadata: {
    kernel_info: { name: 'synapse_pyspark' },
    language_info: { name: 'python' },
    dependencies: { lakehouse: {
      default_lakehouse: lakehouse.id,
      default_lakehouse_name: lakehouse.displayName,
      default_lakehouse_workspace_id: workspaceId,
    } },
  },
  cells: [
    { cell_type: 'code', metadata: {}, execution_count: null, outputs: [], source: [configuration] },
    { cell_type: 'code', metadata: {}, execution_count: null, outputs: [], source: [source] },
  ],
};
const definition = {
  format: 'ipynb',
  parts: [{ path: 'notebook-content.ipynb', payloadType: 'InlineBase64', payload: Buffer.from(JSON.stringify(notebook)).toString('base64') }],
};
const notebookItem = await ensure('FabricOpsTelemetryIngestion', 'Notebook', 'notebooks', { definition });
state.notebookId = notebookItem.id;
await save();
await complete(await request(`${workspace}/notebooks/${notebookItem.id}/updateDefinition`, 'POST', { definition }));
console.log(`Lakehouse: ${lakehouse.id}; notebook: ${notebookItem.id}; SQL endpoint: ${sqlEndpointId}`);
let running;
if (state.lastJobUrl) {
  const previous = new URL(state.lastJobUrl);
  const prefix = `${workspace}/items/${notebookItem.id}/jobs/instances/`;
  const previousUrl = `${new URL(base).origin}${previous.pathname}`;
  if (!previousUrl.startsWith(prefix) || !/^[0-9a-f-]{36}$/i.test(previousUrl.slice(prefix.length))) throw new Error('Saved job belongs to another notebook.');
  const job = await request(previousUrl);
  if (!['Completed', 'Failed', 'Cancelled', 'Deduped'].includes(job.status)) running = { pending: previousUrl, retryAfter: 30 };
}
running ??= await request(`${workspace}/items/${notebookItem.id}/jobs/RunNotebook/instances`, 'POST');
if (!running?.pending) throw new Error('Notebook execution did not return its job status URL.');
state.lastJobUrl = running.pending;
await save();
let completed = false;
for (let attempt = 0; attempt < 120; attempt++) {
  await sleep(Math.max(15, running.retryAfter) * 1000);
  const job = await request(running.pending);
  if (job.status === 'Completed') {
    console.log('Notebook completed:', job.exitValue || 'Inspect Lakehouse tables for ingestion results.');
    completed = true;
    break;
  }
  if (['Failed', 'Cancelled', 'Deduped'].includes(job.status)) throw new Error(`Notebook ${job.status}: ${job.failureReason?.errorCode || 'Inspect the notebook run in Fabric for the sanitized failure details.'}`);
  if (attempt % 4 === 0) console.log(`Notebook status: ${job.status}`);
}
if (!completed) throw new Error('Notebook is still running. Inspect the saved job before enabling a schedule.');
const schedulesUrl = `${workspace}/items/${notebookItem.id}/jobs/RunNotebook/schedules`;
const schedules = await request(schedulesUrl);
if (!state.scheduleId && schedules.value?.length) throw new Error('Unrecorded schedules exist. Inspect them before creating another.');
if (!state.scheduleId) {
  const now = new Date();
  const end = new Date(now);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  const schedule = await request(schedulesUrl, 'POST', {
    enabled: true,
    configuration: { type: 'Cron', interval: 15, localTimeZoneId: 'UTC', startDateTime: new Date(now.getTime() + 15 * 60000).toISOString(), endDateTime: end.toISOString() },
  });
  state.scheduleId = schedule.id;
  state.scheduleEnd = end.toISOString();
  await save();
}
const schedule = await request(`${schedulesUrl}/${state.scheduleId}`);
if (!schedule.enabled) throw new Error('The recorded ingestion schedule is disabled.');
console.log(`Verified ingestion schedule ${schedule.id}, every ${schedule.configuration.interval} minutes through ${schedule.configuration.endDateTime}.`);
