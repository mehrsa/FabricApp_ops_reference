import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  assertNoBindingOverrides, readWorkspaceBindings, writeWorkspaceBindings,
  validateWorkspaceBindings, resolveObservabilityTarget, sourceBindings,
} from './workspace-bindings.mjs';
import { createObservabilityNotebook } from './provision-observability.mjs';

const require = createRequire(new URL('../packages/frontend/package.json', import.meta.url));
const { parse } = require('yaml');
const config = parse(await readFile(new URL('../rayfin/rayfin.yml', import.meta.url), 'utf8'));
const workspaceA = '10000000-0000-0000-0000-000000000001';
const workspaceB = '10000000-0000-0000-0000-000000000002';
const appA = '20000000-0000-0000-0000-000000000001';
const appB = '20000000-0000-0000-0000-000000000002';
const endpoint = '30000000-0000-0000-0000-000000000002';
const bindings = workspaceId => ({
  HUB_WORKSPACE_ID: workspaceId,
  ...Object.fromEntries(Object.values(sourceBindings).map(key => [key, endpoint])),
});

test('switches workspace bindings without retaining the old health endpoint or replacing unrelated settings', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'contoso-bindings-'));
  const envPath = path.join(directory, '.env');
  try {
    await writeFile(envPath, 'KEEP_SETTING=yes\n');
    await writeWorkspaceBindings(envPath, bindings(workspaceA), {});
    const business = bindings(workspaceB);
    delete business.HUB_HEALTH_ENDPOINT_ID;
    await writeWorkspaceBindings(envPath, business, {});
    const pending = await readWorkspaceBindings(envPath, {});
    assert.equal(pending.HUB_WORKSPACE_ID, workspaceB);
    assert.equal(pending.HUB_HEALTH_ENDPOINT_ID, undefined);
    assert.throws(() => validateWorkspaceBindings(workspaceB, pending, config.connectors), /HUB_HEALTH_ENDPOINT_ID/);
    await writeWorkspaceBindings(envPath, { HUB_WORKSPACE_ID: workspaceB, HUB_HEALTH_ENDPOINT_ID: endpoint }, {});
    const ready = await readWorkspaceBindings(envPath, {});
    validateWorkspaceBindings(workspaceB, ready, config.connectors);
    assert.equal(ready.HUB_METRICS_ID, endpoint);
    const text = await readFile(envPath, 'utf8');
    assert.match(text, /^KEEP_SETTING=yes/m);
    assert.equal(text.match(/^HUB_WORKSPACE_ID=/gm).length, 1);
    assert.throws(() => validateWorkspaceBindings(workspaceA, ready, config.connectors), /explicitly selected workspace/);
    await assert.rejects(readWorkspaceBindings(envPath, { HUB_HEALTH_ENDPOINT_ID: appA }), /shell override/);
    await assert.rejects(writeWorkspaceBindings(envPath, bindings(workspaceA), { HUB_WORKSPACE_ID: workspaceB }), /shell override/);
    assert.equal(await readFile(envPath, 'utf8'), text);
  } finally {
    await rm(directory, { recursive: true });
  }
});

test('rejects shell bindings before provisioning, even when they happen to match the previous target', () => {
  assert.throws(() => assertNoBindingOverrides({ HUB_WORKSPACE_ID: workspaceA }), /before provisioning/);
  assert.throws(() => assertNoBindingOverrides({ HUB_HEALTH_ENDPOINT_ID: endpoint }), /HUB_HEALTH_ENDPOINT_ID/);
  assertNoBindingOverrides({});
});

test('requires every shipped connector to use the provisioned workspace, including health and itemless IQ', () => {
  validateWorkspaceBindings(workspaceB, bindings(workspaceB), config.connectors);
  const stale = structuredClone(config.connectors);
  stale.find(connector => connector.name === 'health').config = { workspaceId: workspaceA, itemId: appA };
  assert.throws(() => validateWorkspaceBindings(workspaceB, bindings(workspaceB), stale), /Connector health/);
  const itemful = structuredClone(config.connectors);
  itemful.find(connector => connector.name === 'fabriciq').config.itemId = appA;
  assert.throws(() => validateWorkspaceBindings(workspaceB, bindings(workspaceB), itemful), /itemless/);
});

test('requires an explicit matching recorded app for ingestion, but never selects the old app during preparation', () => {
  const old = { fabricWorkspaceId: workspaceA, rayfinItemId: appA };
  assert.equal(resolveObservabilityTarget(workspaceB, old, true), undefined);
  assert.equal(resolveObservabilityTarget(workspaceB, undefined, true), undefined);
  assert.throws(() => resolveObservabilityTarget(workspaceB, old), /recorded app does not match/);
  assert.throws(() => resolveObservabilityTarget(workspaceB, undefined), /recorded app does not match/);
  assert.throws(() => resolveObservabilityTarget(undefined, old, true), /explicitly selected workspace/);
  const target = { fabricWorkspaceId: workspaceB, rayfinItemId: appB };
  assert.throws(() => resolveObservabilityTarget(workspaceB, target, false, appA), /recorded app does not match/);
  assert.equal(resolveObservabilityTarget(workspaceB, target, false, appB), appB);
});

test('notebook preparation has no app reference, and ingestion uses only the explicitly selected workspace/app', () => {
  const lakehouse = { id: endpoint, displayName: 'FabricOpsObservability' };
  const prepare = createObservabilityNotebook({ workspaceId: workspaceB, lakehouse, source: 'run()', prepare: true });
  const decoded = definition => JSON.parse(Buffer.from(definition.parts[0].payload, 'base64').toString('utf8'));
  const prepared = decoded(prepare);
  assert.match(prepared.cells[0].source[0], /PREPARE_ONLY = True/);
  assert.doesNotMatch(prepared.cells[0].source[0], /APP_ID|QUERY_URL|PROBE_URL/);
  for (const [workspaceId, appId] of [[workspaceA, appA], [workspaceB, appB]]) {
    const base = `https://api.fabric.microsoft.com/v1/workspaces/${workspaceId}/appBackends/${appId}/__private/`;
    const options = { workspaceId, appId, lakehouse, source: 'run()', prepare: false, queryUrl: `${base}telemetry-query`, probeUrl: `${base}publishable-key` };
    const notebook = decoded(createObservabilityNotebook(options));
    assert.equal(notebook.metadata.dependencies.lakehouse.default_lakehouse_workspace_id, workspaceId);
    assert.match(notebook.cells[0].source[0], new RegExp(`abfss://${workspaceId}@onelake`));
    assert.match(notebook.cells[0].source[0], new RegExp(`APP_ID = "${appId}"`));
    assert.throws(() => createObservabilityNotebook({ ...options, workspaceId: workspaceId === workspaceA ? workspaceB : workspaceA }), /Notebook endpoint/);
  }
});

test('deployment wrapper prepares local health before publishing and stops before ingestion on a wrong target or missing health', { skip: process.platform !== 'win32' }, async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'contoso-deploy-'));
  const { mkdir } = await import('node:fs/promises');
  try {
    await mkdir(path.join(directory, 'scripts'));
    await writeFile(path.join(directory, 'scripts', 'deploy.ps1'), await readFile(new URL('deploy.ps1', import.meta.url)));
    const harness = `
param([string]$Target, [string]$Scenario)
$ErrorActionPreference = 'Stop'
$global:Calls = New-Object 'System.Collections.Generic.List[string]'
$app = '${appB}'
function global:npm {
    param([Parameter(ValueFromRemainingArguments=$true)][string[]]$Values)
    $global:Calls.Add('npm ' + ($Values -join ' '))
    $global:LASTEXITCODE = 0
}
function global:node {
    param([Parameter(ValueFromRemainingArguments=$true)][string[]]$Values)
    $global:Calls.Add('node ' + ($Values -join ' '))
    $global:LASTEXITCODE = 0
    if ($Values -contains 'storage') { 'No changes detected'; return }
    if ($Values -contains 'status') { '{"status":"success"}'; return }
    if (-not $global:Calls.Contains("npm run observability:provision -- --workspace-id $Target --prepare --apply")) { throw 'Health must be prepared before any app deployment.' }
    if (-not $global:Calls.Contains("npm run validate:workspace -- --workspace-id $Target")) { throw 'Workspace must be validated before app deployment.' }
    if ($Values -contains '-n') { @{ plan = @{ workspaceId = $Target } } | ConvertTo-Json -Depth 5; return }
    $generated = @('warehouse', 'lakehouse', 'inventory', 'health', 'metrics', 'fabriciq') | ForEach-Object {
        if ($Scenario -ne 'missing-health' -or $_ -ne 'health') { @{ name = $_; status = 'success' } }
    }
    $returnedWorkspace = if ($Scenario -eq 'wrong-workspace') { '${workspaceA}' } else { $Target }
    @{ status = 'success'; deployment = @{ fabricWorkspaceId = $returnedWorkspace; rayfinItemId = $app }; generate = @($generated) } | ConvertTo-Json -Depth 8
}
try {
    . (Join-Path $PSScriptRoot 'scripts\\deploy.ps1') -WorkspaceId $Target -Apply
    if ($Scenario -ne 'success') { throw 'Expected the wrapper to reject this deployment.' }
    if (-not $global:Calls.Contains("npm run observability:provision -- --workspace-id $Target --app-id $app --apply")) { throw 'Ingestion must be bound to the returned workspace/app.' }
    '__WORKFLOW_OK__'
} catch {
    $message = $_.Exception.Message
    if ($Scenario -eq 'success') { throw }
    if ($Scenario -eq 'wrong-workspace' -and $message -notmatch 'Deployment result does not match') { throw }
    if ($Scenario -eq 'missing-health' -and $message -notmatch 'connector result for health') { throw }
    if (@($global:Calls | Where-Object { $_ -match '--app-id' }).Count -gt 0) { throw 'Invalid deployment must not configure ingestion.' }
    '__REJECTED_SAFELY__'
}
`;
    const harnessPath = path.join(directory, 'harness.ps1');
    await writeFile(harnessPath, harness);
    const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    for (const [target, scenario] of [[workspaceA, 'success'], [workspaceB, 'success'], [workspaceB, 'wrong-workspace'], [workspaceB, 'missing-health']]) {
      const output = execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-File', harnessPath, target, scenario], { encoding: 'utf8', timeout: 30000 });
      assert.match(output, scenario === 'success' ? /__WORKFLOW_OK__/ : /__REJECTED_SAFELY__/);
    }
  } finally {
    await rm(directory, { recursive: true });
  }
});
