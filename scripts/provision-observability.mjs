import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getAuthenticatedToken } from '@microsoft/rayfin-cli/_internal/auth';
import { getRemoteTelemetryQueryUrl, getRemoteEndpoint, getActiveDeploymentEnvVars } from '../node_modules/@microsoft/rayfin-cli/dist/utils/remote-endpoint-utils.js';
import { waitForLakehouseSqlEndpoint } from './provision-lakehouse.mjs';
import { assertNoBindingOverrides, resolveObservabilityTarget, writeWorkspaceBindings } from './workspace-bindings.mjs';

const signals = 'requests|dependencies|pageViews|traces|exceptions|customEvents';
const safeCode = value => typeof value === 'string' && /^[a-z\d_.-]{1,100}$/i.test(value) ? value : undefined;
const safeRequestId = value => typeof value === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value) ? value : undefined;

export async function checkTelemetryQuery({ workspaceId, appId, queryUrl }, {
  fetcher = fetch,
  getToken = getAuthenticatedToken,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  if (!queryUrl || !new URL(queryUrl).pathname.endsWith(`/workspaces/${workspaceId}/appBackends/${appId}/__private/telemetry-query`)) {
    throw new Error('Telemetry preflight does not belong to the selected workspace/app.');
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetcher(queryUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${(await getToken()).token}`,
        'x-ms-workload-resource-moniker': appId,
        'Content-Type': 'application/json',
        Accept: 'application/x-ndjson',
      },
      body: JSON.stringify({ kql: 'requests | take 1 | project timestamp', timespan: 'PT1H', maxRows: 1 }),
      signal: AbortSignal.timeout(60000),
    });
    if (response.ok) {
      const text = await response.text();
      for (const line of text.split(/\r?\n/).filter(line => line.trim())) {
        let row;
        try { row = JSON.parse(line); } catch { throw new Error('Telemetry preflight returned an invalid response. Verify the app telemetry adapter before starting ingestion.'); }
        if (!row || Array.isArray(row) || typeof row !== 'object') throw new Error('Telemetry preflight returned an invalid response.');
      }
      return;
    }
    const body = await response.json().catch(() => ({}));
    const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
    const code = safeCode(payload.code || payload.errorCode || payload.error?.code);
    const requestId = safeRequestId(response.headers.get('requestid') || response.headers.get('x-ms-root-activity-id') || payload.requestId);
    const retriable = response.status === 429 || (response.status >= 500 && (payload.isRetriable === true || payload.error?.isRetriable === true));
    if (retriable && attempt < 2) {
      const seconds = Number(response.headers.get('retry-after'));
      await wait(Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 30) * 1000 : 15000);
      continue;
    }
    throw new Error(`Telemetry preflight failed: HTTP ${response.status}${code ? `; code ${code}` : ''}${requestId ? `; RequestId ${requestId}` : ''}. Ingestion was not started. Check this app's telemetry provisioning/query adapter and item Write permission, then rerun ingestion for the same workspace/app. Do not delete resources or disable telemetry.`);
  }
}

export async function readNotebookTelemetryFailure({ workspaceId, notebookId, jobId }, {
  fetcher = fetch,
  getToken = getAuthenticatedToken,
} = {}) {
  try {
    const base = `https://api.fabric.microsoft.com/v1/workspaces/${workspaceId}/notebooks/${notebookId}/livySessions`;
    const headers = { Authorization: `Bearer ${(await getToken()).token}` };
    const options = { headers, signal: AbortSignal.timeout(15000) };
    let url = base;
    let session;
    for (let page = 0; url && page < 5; page++) {
      if (new URL(url).origin !== 'https://api.fabric.microsoft.com' || new URL(url).pathname !== new URL(base).pathname) return undefined;
      const response = await fetcher(url, options);
      if (!response.ok) return undefined;
      const result = await response.json();
      session = result.value?.find(value => value.jobInstanceId === jobId);
      if (session) break;
      url = result.continuationUri;
    }
    if (!session || !safeRequestId(session.livyId) || !/^application_\d+_\d+$/.test(session.sparkApplicationId)) return undefined;
    const response = await fetcher(`${base}/${session.livyId}/applications/${session.sparkApplicationId}/logs?type=driver&fileName=stdout&isDownload=true&isPartial=true&offset=0&size=65536`, {
      headers, signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return undefined;
    const text = await response.text();
    const match = text.match(new RegExp(`RuntimeError: Telemetry query for (${signals}) failed: HTTP (\\d{3})([^\\r\\n]{0,400})`));
    if (!match) return undefined;
    const code = safeCode(match[3].match(/; code ([a-z\d_.-]+)/i)?.[1]);
    const requestId = safeRequestId(match[3].match(/; RequestId ([a-f\d-]+)/i)?.[1]);
    return `Telemetry query for ${match[1]} failed: HTTP ${match[2]}${code ? `; code ${code}` : ''}${requestId ? `; RequestId ${requestId}` : ''}. Check the app telemetry adapter and notebook owner's item Write permission before retrying.`;
  } catch {
    return undefined;
  }
}

export function createObservabilityNotebook({ workspaceId, lakehouse, source, prepare, appId, queryUrl, probeUrl }) {
  if (!prepare) {
    const prefix = `/workspaces/${workspaceId}/appBackends/${appId}/__private/`;
    for (const [url, suffix] of [[queryUrl, 'telemetry-query'], [probeUrl, 'publishable-key']]) {
      if (!url || !new URL(url).pathname.endsWith(prefix + suffix)) throw new Error('Notebook endpoint does not belong to the explicitly selected workspace/app.');
    }
  }
  const settings = {
    PREPARE_ONLY: prepare,
    ...(!prepare ? { APP_ID: appId, QUERY_URL: queryUrl, PROBE_URL: probeUrl } : {}),
    LAKEHOUSE_PATH: `abfss://${workspaceId}@onelake.dfs.fabric.microsoft.com/${lakehouse.id}`,
  };
  const configuration = Object.entries(settings).map(([key, value]) => `${key} = ${typeof value === 'boolean' ? value ? 'True' : 'False' : JSON.stringify(value)}`).join('\n');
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
  return {
    format: 'ipynb',
    parts: [{ path: 'notebook-content.ipynb', payloadType: 'InlineBase64', payload: Buffer.from(JSON.stringify(notebook)).toString('base64') }],
  };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const prepare = args.includes('--prepare');
  if (!args.includes('--workspace-id')) throw new Error('Supply --workspace-id <GUID>. Use --prepare before the first app deployment.');
  const workspaceId = args[args.indexOf('--workspace-id') + 1]?.toLowerCase();
  const expectedAppId = args.includes('--app-id') ? args[args.indexOf('--app-id') + 1]?.toLowerCase() : undefined;
  if (args.includes('--app-id') && !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(expectedAppId || '')) throw new Error('Supply --app-id <GUID> when checking a specific deployed app.');
  const deployment = getActiveDeploymentEnvVars();
  const appId = resolveObservabilityTarget(workspaceId, deployment, prepare, expectedAppId);
  assertNoBindingOverrides();
  const base = 'https://api.fabric.microsoft.com/v1';
  const workspace = `${base}/workspaces/${workspaceId}`;
  const description = 'Contoso Operations observability. Managed by scripts/provision-observability.mjs.';
  const directory = path.join(root, '.provisioning');
  const statePath = path.join(directory, `${workspaceId}-observability.json`);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  let state = {};
  try { state = JSON.parse(await readFile(statePath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!prepare && state.appId && state.appId !== appId) throw new Error('Saved observability state belongs to another app. Review the existing reporting resources before rebinding.');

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
    if (!prepare) state.appId = appId;
    await writeFile(statePath, JSON.stringify(state, null, 2));
  }
  async function ensure(name, type, collection, extra = {}) {
    const matches = (await items()).filter(item => item.displayName === name && item.type === type);
    if (matches.length > 1) throw new Error(`Multiple ${name} items exist.`);
    const legacy = `Fabric Operations Hub observability for ${state.appId || appId}. Managed by scripts/provision-observability.mjs.`;
    if (matches[0] && ![description, legacy].includes(matches[0].description)) throw new Error(`${name} exists but is not owned by this app's observability setup.`);
    const savedId = type === 'Lakehouse' ? state.lakehouseId : state.notebookId;
    if (!matches[0] && savedId) throw new Error(`${name} is missing despite saved provisioning state. Review the resource before recreating it.`);
    if (matches[0] && savedId && matches[0].id !== savedId) throw new Error(`${name} no longer matches the saved resource. Review ownership before rebinding.`);
    if (matches[0]) return matches[0];
    const result = await complete(await request(`${workspace}/${collection}`, 'POST', { displayName: name, description, ...extra }));
    const item = result?.id ? result : (await items()).find(value => value.displayName === name && value.type === type);
    if (!item) throw new Error(`${name} is not discoverable after creation.`);
    return item;
  }

  const verified = await request(workspace);
  console.log(`Target: ${verified.displayName} (${workspaceId})${prepare ? ', reporting preparation only' : `, app ${appId}`}`);
  console.log(prepare
    ? 'Plan: dedicated FabricOpsObservability Lakehouse; prepare empty reporting tables without replacing existing data; bind its SQL endpoint. No telemetry queries or schedule creation.'
    : 'Plan: configure FabricOpsTelemetryIngestion for this app; 15-minute schedule after a verified ingestion run. Sanitized records retained for 30 days; 24-hour reports.');
  if (!apply) process.exit(0);
  if (!prepare) {
    await checkTelemetryQuery({ workspaceId, appId, queryUrl: getRemoteTelemetryQueryUrl() });
    console.log('App-scoped telemetry query preflight passed. This verifies query access, not event ingestion or the notebook execution identity.');
  }
  const lakehouse = await ensure('FabricOpsObservability', 'Lakehouse', 'lakehouses');
  state.lakehouseId = lakehouse.id;
  await save();
  const sqlEndpointId = await waitForLakehouseSqlEndpoint(() => request(`${workspace}/lakehouses/${lakehouse.id}`));
  state.sqlEndpointId = sqlEndpointId;
  await save();
  async function bindHealth() {
    await writeWorkspaceBindings(path.join(root, 'rayfin', '.env'), {
      HUB_WORKSPACE_ID: workspaceId,
      HUB_HEALTH_ENDPOINT_ID: sqlEndpointId,
    });
    console.log('Health connector bound to the target workspace SQL endpoint in rayfin/.env.');
  }
  if (prepare && (state.initialized || state.scheduleId)) {
    await ensure('FabricOpsTelemetryIngestion', 'Notebook', 'notebooks');
    await bindHealth();
    console.log('Reporting tables were already prepared; existing notebook definition, schedule, and data were preserved.');
    process.exit(0);
  }
  const source = await readFile(path.join(root, 'scripts', 'telemetry-ingestion.py'), 'utf8');
  const definition = createObservabilityNotebook({
    workspaceId, lakehouse, source, prepare, appId,
    queryUrl: prepare ? undefined : getRemoteTelemetryQueryUrl(),
    probeUrl: prepare ? undefined : `${getRemoteEndpoint()}/__private/publishable-key`,
  });
  const notebookItem = await ensure('FabricOpsTelemetryIngestion', 'Notebook', 'notebooks', { definition });
  state.notebookId = notebookItem.id;
  await save();
  console.log(`Lakehouse: ${lakehouse.id}; notebook: ${notebookItem.id}; SQL endpoint: ${sqlEndpointId}`);
  let running;
  if (state.lastJobUrl) {
    const previous = new URL(state.lastJobUrl);
    const prefix = `${workspace}/items/${notebookItem.id}/jobs/instances/`;
    const previousUrl = `${new URL(base).origin}${previous.pathname}`;
    if (!previousUrl.startsWith(prefix) || !/^[0-9a-f-]{36}$/i.test(previousUrl.slice(prefix.length))) throw new Error('Saved job belongs to another notebook.');
    const job = await request(previousUrl);
    if (!['Completed', 'Failed', 'Cancelled', 'Deduped'].includes(job.status)) {
      if ((state.lastJobPhase || 'ingest') !== (prepare ? 'prepare' : 'ingest')) throw new Error('A notebook run from the other setup phase is still pending. Wait for it to finish before changing the notebook definition.');
      running = { pending: previousUrl, retryAfter: 30 };
    }
  }
  if (!running) await complete(await request(`${workspace}/notebooks/${notebookItem.id}/updateDefinition`, 'POST', { definition }));
  running ??= await request(`${workspace}/items/${notebookItem.id}/jobs/RunNotebook/instances`, 'POST');
  if (!running?.pending) throw new Error('Notebook execution did not return its job status URL.');
  state.lastJobUrl = running.pending;
  state.lastJobPhase = prepare ? 'prepare' : 'ingest';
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
    if (['Failed', 'Cancelled', 'Deduped'].includes(job.status)) {
      const detail = await readNotebookTelemetryFailure({
        workspaceId, notebookId: notebookItem.id, jobId: new URL(running.pending).pathname.split('/').pop(),
      });
      throw new Error(`Notebook ${prepare ? 'preparation' : 'ingestion'} ${job.status}: ${job.failureReason?.errorCode || 'job-failed'}.${detail ? ` ${detail}` : ' Open the failed notebook run and inspect its cell error/driver stdout; the session cancellation code is not the underlying cause.'} Notebook ${notebookItem.id}; job ${new URL(running.pending).pathname.split('/').pop()}. Existing resources and saved state were preserved.`);
    }
    if (attempt % 4 === 0) console.log(`Notebook status: ${job.status}`);
  }
  if (!completed) throw new Error('Notebook is still running. Inspect the saved job before enabling a schedule.');
  state.initialized = true;
  await save();
  await bindHealth();
  if (prepare) {
    console.log('Reporting tables prepared. Deploy the app to this workspace, then configure ingestion for that recorded app.');
    process.exit(0);
  }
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
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
