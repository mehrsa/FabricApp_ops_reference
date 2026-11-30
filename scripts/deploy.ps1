param(
    [Parameter(Mandatory = $true)]
    [Guid]$WorkspaceId,
    [switch]$Apply
)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$workspace = $WorkspaceId.ToString()

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE." }
}

function Invoke-Captured {
    param([string]$Program, [string[]]$Arguments)
    $ErrorActionPreference = 'Continue'
    $text = (& $Program @Arguments 2>&1 | ForEach-Object { $_.ToString() } | Out-String)
    if ($LASTEXITCODE -ne 0) { throw $text }
    return $text
}

if (-not $Apply) {
    Invoke-Checked npm @('run', 'provision', '--', '--workspace-id', $workspace)
    Invoke-Checked npm @('run', 'observability:provision', '--', '--workspace-id', $workspace, '--prepare')
    Write-Host 'With -Apply: provision the demo workloads and reporting tables, verify workspace-local bindings, validate, preview the exact target, publish the app, configure app-local ingestion/scheduling, and verify storage apply is idempotent.'
    Write-Host 'No changes were made. Re-run with -Apply only after reviewing the workspace and cloud prerequisites.'
    exit 0
}

Invoke-Checked npm @('run', 'provision', '--', '--workspace-id', $workspace, '--apply')
Invoke-Checked npm @('run', 'observability:provision', '--', '--workspace-id', $workspace, '--prepare', '--apply')
Invoke-Checked npm @('run', 'validate:workspace', '--', '--workspace-id', $workspace)
foreach ($gate in @('typecheck', 'build', 'lint', 'test', 'validate:functions')) {
    Invoke-Checked npm @('run', $gate)
}

$visual = & npm run validate:visual
$visual | Write-Host
if ($LASTEXITCODE -ne 0) {
    $visualText = $visual -join "`n"
    if ($visualText -notmatch '"status":\s*"incomplete"' -or $visualText -notmatch '"schemasChecked":\s*0') {
        throw 'Visual validation failed; do not deploy.'
    }
    Invoke-Checked npm @('run', 'validate:visual:preview')
    Write-Warning 'HTML/CSS charts require the browser validation checklist in README.md; static visual coverage is incomplete.'
}

$node = Join-Path (Get-Location) 'node_modules\node\bin\node.exe'
if (-not (Test-Path $node)) { $node = 'node' }
$cli = Join-Path (Get-Location) 'node_modules\@microsoft\rayfin-cli\scripts\main'
$previewText = (& $node $cli up -n --workspace-id $workspace --json | Out-String)
if ($LASTEXITCODE -ne 0) { throw $previewText }
$preview = $previewText | ConvertFrom-Json
if ($preview.plan.workspaceId -ne $workspace) { throw 'Preview workspace does not match the explicitly approved target.' }
$previewText | Write-Host
$resultText = (& $node $cli up --workspace-id $workspace --json | Out-String)
if ($LASTEXITCODE -ne 0) { throw $resultText }
$result = $resultText | ConvertFrom-Json
$resultText | Write-Host
if ($result.status -ne 'success') { throw 'Deployment did not succeed.' }
if ($result.deployment.fabricWorkspaceId -ne $workspace -or -not $result.deployment.rayfinItemId) { throw 'Deployment result does not match the approved workspace/app.' }
foreach ($name in @('warehouse', 'lakehouse', 'inventory', 'metrics', 'fabriciq', 'health')) {
    $generated = @($result.generate | Where-Object { $_.name -eq $name })
    if ($generated.Count -ne 1) { throw "Missing or ambiguous connector result for $name." }
    if ($generated[0].status -eq 'success') { continue }
    if ($name -in @('metrics', 'fabriciq') -and $generated[0].status -eq 'skipped' -and $generated[0].skipReason -eq 'non-graphql-connector') { continue }
    throw "Required connector $name did not complete its generation path."
}
Invoke-Checked npm @('run', 'observability:provision', '--', '--workspace-id', $workspace, '--app-id', $result.deployment.rayfinItemId, '--apply')
Invoke-Checked npm @('run', 'validate:workspace', '--', '--workspace-id', $workspace)
Invoke-Checked $node @($cli, 'up', 'storage', 'apply')
$secondStorage = Invoke-Captured $node @($cli, 'up', 'storage', 'apply')
$secondStorage | Write-Host
if ($secondStorage -notmatch 'No changes detected') { throw 'Second storage apply was not idempotent.' }
Invoke-Checked $node @($cli, 'up', 'status', '--json')
Write-Host 'App published and workspace-local reporting configured. Complete README.md live connector, browser, and persistence checks, then bootstrap an administrator separately.'
