import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Connection, Request } from 'tedious';
import { waitForLakehouseSqlEndpoint } from './provision-lakehouse.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const workspaceId = args[args.indexOf('--workspace-id') + 1];
const apply = args.includes('--apply');
if (!args.includes('--workspace-id') || !/^[a-f\d-]{36}$/i.test(workspaceId)) {
  throw new Error('Supply --workspace-id <GUID>. Add --apply to create and seed workloads.');
}
const base = 'https://api.fabric.microsoft.com/v1';
const workspace = `${base}/workspaces/${workspaceId}`;
const prefix = 'FabricOps';
const directory = path.join(root, '.provisioning');
const statePath = path.join(directory, `${workspaceId}.json`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const tokenCache = new Map();
function token(resource) {
  if (!tokenCache.has(resource)) {
    const command = `az account get-access-token --resource ${resource} --query accessToken -o tsv`;
    const output = process.platform === 'win32'
      ? execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], { encoding: 'utf8' })
      : execFileSync('az', command.split(' ').slice(1), { encoding: 'utf8' });
    tokenCache.set(resource, output.trim());
  }
  return tokenCache.get(resource);
}
async function request(url, options = {}, resource = 'https://api.fabric.microsoft.com') {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token(resource)}`, 'Content-Type': 'application/json', ...options.headers },
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    const text = await response.text();
    let code;
    try { code = JSON.parse(text).errorCode || JSON.parse(text).error?.code; } catch { /* No provider body in logs. */ }
    throw new Error(`${options.method || 'GET'} ${new URL(url).pathname}: HTTP ${response.status}${code ? ` (${code})` : ''}`);
  }
  if (response.status === 202 && response.headers.get('location')) {
    const operationId = response.headers.get('x-ms-operation-id');
    const location = operationId && new URL(url).origin === new URL(base).origin
      ? new URL(`${base}/operations/${encodeURIComponent(operationId)}`)
      : new URL(response.headers.get('location'), url);
    if (location.origin !== new URL(url).origin) throw new Error('Unexpected operation polling origin.');
    for (let attempt = 0; attempt < 120; attempt++) {
      await sleep(Math.min(30, Math.max(2, Number(response.headers.get('retry-after')) || 5)) * 1000);
      const progress = await request(location.href, {}, resource);
      if (['Failed', 'Cancelled', 'Canceled'].includes(progress?.status)) {
        throw new Error(`Fabric operation ${progress.status}: ${progress.error?.errorCode || progress.error?.code || ''} ${progress.error?.message || ''}`);
      }
      if (progress?.status === 'Succeeded') {
        return { operationResult: `${location.href}/result` };
      }
      if (progress && !progress.status) return progress;
    }
    throw new Error('Fabric operation timed out; rerun to resume safely.');
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
const post = (url, body, resource) => request(url, { method: 'POST', body: JSON.stringify(body) }, resource);
async function items() {
  let url = `${workspace}/items`;
  const result = [];
  while (url) {
    const page = await request(url);
    result.push(...page.value);
    url = page.continuationUri || null;
    if (url && new URL(url).origin !== new URL(base).origin) throw new Error('Unexpected pagination origin.');
  }
  return result;
}
let state = {};
try { state = JSON.parse(await readFile(statePath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
async function save() {
  await mkdir(directory, { recursive: true });
  await writeFile(statePath, JSON.stringify(state, null, 2));
}
const verifiedWorkspace = await request(workspace);
console.log(`Target: ${verifiedWorkspace.displayName} (${workspaceId})`);
if (!apply) {
  console.log('Plan: create/reuse FabricOpsWarehouse, FabricOpsLakehouse, FabricOpsInventory, FabricOpsMetrics; seed synthetic data only in these demo items. No existing unrelated items are modified.');
  process.exit(0);
}
async function ensure(key, type, collection, displayName, extra = {}) {
  const existing = (await items()).filter(item => item.displayName === displayName && item.type === type);
  if (existing.length > 1) throw new Error(`Ambiguous item ${displayName}.`);
  if (existing.length === 1 && state[key]?.id !== existing[0].id &&
      existing[0].description !== 'Fabric Operations Hub: synthetic demo data. Managed by scripts/provision.mjs.') {
    throw new Error(`${displayName} already exists but is not recorded as owned by this deployment. Choose a clean workspace or explicitly review/adopt it in the local state file.`);
  }
  if (!existing.length) {
    console.log(`Creating ${displayName}...`);
    await post(`${workspace}/${collection}`, {
      displayName, description: 'Fabric Operations Hub: synthetic demo data. Managed by scripts/provision.mjs.', ...extra,
    });
  }
  const item = (await items()).find(item => item.displayName === displayName && item.type === type);
  if (!item) throw new Error(`Created ${displayName} not yet discoverable; rerun after provisioning completes.`);
  state[key] = { ...(state[key]?.id === item.id ? state[key] : {}), id: item.id, name: item.displayName };
  await save();
  return request(`${workspace}/${collection}/${item.id}`);
}
const warehouseItem = await ensure('warehouse', 'Warehouse', 'warehouses', `${prefix}Warehouse`);
const lakehouse = await ensure('lakehouse', 'Lakehouse', 'lakehouses', `${prefix}Lakehouse`);
const sqlDatabase = await ensure('inventory', 'SQLDatabase', 'sqlDatabases', `${prefix}Inventory`);

async function sql(server, database, statements) {
  const host = server.replace(/^tcp:/i, '').split(',')[0];
  if (!/^[\w.-]+$/.test(host)) throw new Error('Invalid SQL server endpoint.');
  const connection = new Connection({
    server: host,
    authentication: { type: 'azure-active-directory-access-token', options: { token: token('https://database.windows.net/') } },
    options: { database, encrypt: true, trustServerCertificate: false, connectTimeout: 60000, requestTimeout: 120000 },
  });
  await new Promise((resolve, reject) => { connection.once('connect', error => error ? reject(error) : resolve()); connection.connect(); });
  try {
    for (const statement of statements) {
      await new Promise((resolve, reject) => connection.execSql(new Request(statement, error => error ? reject(error) : resolve())));
    }
  } finally { connection.close(); }
}
const regions = ['North', 'South', 'East', 'West'];
const monthly = Array.from({ length: 48 }, (_, index) => {
  const region = regions[index % 4];
  const month = Math.floor(index / 4) + 1;
  return { id: index + 1, month: `2026-${String(month).padStart(2, '0')}`, region, revenue: 42000 + month * 1700 + (index % 4) * 6300, orders: 180 + month * 9 + (index % 4) * 17 };
});
if (!state.warehouse.seeded) {
  await sql(warehouseItem.properties.connectionString, warehouseItem.displayName, [
    "IF OBJECT_ID('dbo.MonthlySales') IS NULL CREATE TABLE dbo.MonthlySales (id int NOT NULL, month varchar(7) NOT NULL, region varchar(20) NOT NULL, revenue decimal(18,2) NOT NULL, orders int NOT NULL)",
    ...monthly.map(row => `IF NOT EXISTS (SELECT 1 FROM dbo.MonthlySales WHERE id=${row.id}) INSERT dbo.MonthlySales VALUES (${row.id},'${row.month}','${row.region}',${row.revenue},${row.orders})`),
  ]);
  state.warehouse.seeded = true;
  await save();
}
if (!state.inventory.seeded) {
  await sql(sqlDatabase.properties.serverFqdn, sqlDatabase.properties.databaseName, [
    "IF OBJECT_ID('dbo.Inventory') IS NULL CREATE TABLE dbo.Inventory (id int NOT NULL PRIMARY KEY, sku nvarchar(40) NOT NULL, product nvarchar(100) NOT NULL, region nvarchar(20) NOT NULL, available int NOT NULL, reorderLevel int NOT NULL)",
    ...Array.from({ length: 16 }, (_, index) => `IF NOT EXISTS (SELECT 1 FROM dbo.Inventory WHERE id=${index + 1}) INSERT dbo.Inventory VALUES (${index + 1},'SKU-${1000 + index}','${['Field sensor', 'Control panel', 'Gateway', 'Power module'][Math.floor(index / 4)]}','${regions[index % 4]}',${8 + (index * 19) % 140},30)`),
  ]);
  state.inventory.seeded = true;
  await save();
}
if (!state.lakehouse.seeded) {
  const csv = ['id,facility,region,onTimePercent,shipments,exceptions', ...Array.from({ length: 12 }, (_, index) =>
    `${index + 1},Depot ${index + 1},${regions[index % 4]},${88 + index % 12},${150 + index * 23},${2 + index % 7}`)].join('\n');
  const endpoint = verifiedWorkspace.oneLakeEndpoints?.dfsEndpoint || 'https://onelake.dfs.fabric.microsoft.com';
  const url = `${endpoint}/${workspaceId}/${lakehouse.id}/Files/fulfillment.csv`;
  for (const [suffix, method, body] of [
    ['?resource=file', 'PUT', undefined],
    ['?action=append&position=0', 'PATCH', csv],
    [`?action=flush&position=${Buffer.byteLength(csv)}`, 'PATCH', undefined],
  ]) {
    const response = await fetch(`${url}${suffix}`, {
      method, body,
      headers: { Authorization: `Bearer ${token('https://storage.azure.com/')}`, 'x-ms-version': '2021-06-08', 'Content-Type': 'text/plain' },
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw new Error(`OneLake CSV upload HTTP ${response.status}.`);
  }
  await post(`${workspace}/lakehouses/${lakehouse.id}/tables/Fulfillment/load`, {
    relativePath: 'Files/fulfillment.csv', pathType: 'File', mode: 'Overwrite',
    formatOptions: { format: 'Csv', header: true, delimiter: ',' },
  });
  state.lakehouse.seeded = true;
  await save();
}
const model = {
  compatibilityLevel: 1600,
  model: {
    culture: 'en-US', defaultPowerBIDataSourceVersion: 'powerBI_V3',
    tables: [{
      name: 'MonthlySales',
      columns: [
        { name: 'month', dataType: 'string', sourceColumn: 'month' },
        { name: 'region', dataType: 'string', sourceColumn: 'region' },
        { name: 'revenue', dataType: 'double', sourceColumn: 'revenue' },
        { name: 'orders', dataType: 'int64', sourceColumn: 'orders' },
      ],
      measures: [
        { name: 'Total Revenue', expression: 'SUM(MonthlySales[revenue])', formatString: '$#,0' },
        { name: 'Total Orders', expression: 'SUM(MonthlySales[orders])', formatString: '#,0' },
        { name: 'Average order value', expression: 'DIVIDE([Total Revenue], [Total Orders])', formatString: '$#,0.00' },
      ],
      partitions: [{
        name: 'SyntheticMonthlySales', mode: 'import',
        source: { type: 'm', expression: `#table(type table [month=text, region=text, revenue=number, orders=Int64.Type], {${monthly.map(row => `{"${row.month}","${row.region}",${row.revenue},${row.orders}}`).join(',')}})` },
      }],
    }],
  },
};
const metrics = await ensure('metrics', 'SemanticModel', 'semanticModels', `${prefix}Metrics`, {
  definition: {
    format: 'TMSL',
    parts: [
      { path: 'model.bim', payload: Buffer.from(JSON.stringify(model)).toString('base64'), payloadType: 'InlineBase64' },
      { path: 'definition.pbism', payload: Buffer.from(JSON.stringify({ version: '4.0', settings: {} })).toString('base64'), payloadType: 'InlineBase64' },
    ],
  },
});
if (!state.metrics.refreshed) {
  const powerbi = `https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}/datasets/${metrics.id}`;
  await post(`${powerbi}/refreshes`, { notifyOption: 'NoNotification' }, 'https://analysis.windows.net/powerbi/api');
  for (let attempt = 0; attempt < 90; attempt++) {
    await sleep(5000);
    const refresh = (await request(`${powerbi}/refreshes?$top=1`, {}, 'https://analysis.windows.net/powerbi/api')).value[0];
    if (refresh?.status === 'Completed') { state.metrics.refreshed = true; break; }
    if (refresh?.status === 'Failed') throw new Error('Semantic model refresh failed.');
  }
  if (!state.metrics.refreshed) throw new Error('Model refresh timed out.');
  await save();
}
const lakehouseEndpointId = await waitForLakehouseSqlEndpoint(
  () => request(`${workspace}/lakehouses/${lakehouse.id}`),
);
const bindings = {
  HUB_WORKSPACE_ID: workspaceId,
  HUB_WAREHOUSE_ID: warehouseItem.id,
  HUB_LAKEHOUSE_ENDPOINT_ID: lakehouseEndpointId,
  HUB_INVENTORY_ID: sqlDatabase.id,
  HUB_METRICS_ID: metrics.id,
};
const envPath = path.join(root, 'rayfin', '.env');
let env = '';
try { env = await readFile(envPath, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
for (const [key, value] of Object.entries(bindings)) {
  if (!value) throw new Error(`Missing provisioned binding ${key}.`);
  const line = `${key}=${value}`;
  env = new RegExp(`^${key}=.*$`, 'm').test(env)
    ? env.replace(new RegExp(`^${key}=.*$`, 'm'), line)
    : `${env.trimEnd()}\n${line}\n`;
}
await writeFile(envPath, env.trimStart());
console.log(JSON.stringify({ workspaceId, items: state, bindingsWritten: 'rayfin/.env' }, null, 2));
