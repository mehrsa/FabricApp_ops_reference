import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Connection, Request, TYPES } from 'tedious';

const args = process.argv.slice(2);
const value = key => args.includes(key) ? args[args.indexOf(key) + 1] : undefined;
const workspaceId = value('--workspace-id');
const databaseId = value('--database-id');
const userId = value('--user-id');
const role = value('--role');
const guid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
if (!guid.test(workspaceId || '') || !guid.test(databaseId || '') ||
    !userId?.trim() || userId.length > 200 || !['admin', 'operator'].includes(role)) {
  throw new Error('Required: --workspace-id <GUID> --database-id <app-managed SQL GUID> --user-id <Rayfin session subject> --role admin|operator. Add --apply to write.');
}
console.log(`Target workspace ${workspaceId}, SQL database ${databaseId}; requested app role: ${role}.`);
if (!args.includes('--apply')) { console.log('Read-only plan. Add --apply to update this entitlement.'); process.exit(0); }
function token(resource) {
  const command = `az account get-access-token --resource ${resource} --query accessToken -o tsv`;
  return (process.platform === 'win32'
    ? execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], { encoding: 'utf8' })
    : execFileSync('az', command.split(' ').slice(1), { encoding: 'utf8' })).trim();
}
const response = await fetch(`https://api.fabric.microsoft.com/v1/workspaces/${workspaceId}/sqlDatabases/${databaseId}`, {
  headers: { Authorization: `Bearer ${token('https://api.fabric.microsoft.com')}` },
  signal: AbortSignal.timeout(60000),
});
if (!response.ok) throw new Error(`Cannot resolve selected SQL database: HTTP ${response.status}.`);
const database = await response.json();
const server = database.properties.serverFqdn.replace(/^tcp:/i, '').split(',')[0];
if (!/^[\w.-]+$/.test(server)) throw new Error('Invalid SQL server endpoint.');
const connection = new Connection({
  server,
  authentication: { type: 'azure-active-directory-access-token', options: { token: token('https://database.windows.net/') } },
  options: { database: database.properties.databaseName, encrypt: true, trustServerCertificate: false, connectTimeout: 60000, requestTimeout: 60000 },
});
await new Promise((resolve, reject) => {
  connection.once('connect', error => error ? reject(error) : resolve());
  connection.connect();
});
try {
  await new Promise((resolve, reject) => {
    const request = new Request(`
      SET XACT_ABORT ON;
      BEGIN TRANSACTION;
      IF OBJECT_ID('dbo.Memberships') IS NULL THROW 50001, 'Deploy the application schema first.', 1;
      IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Memberships') AND name='UX_HubMembershipUser')
        CREATE UNIQUE INDEX UX_HubMembershipUser ON dbo.Memberships(userId);
      IF EXISTS (SELECT 1 FROM dbo.Memberships WITH (UPDLOCK, HOLDLOCK) WHERE userId=@userId)
        UPDATE dbo.Memberships SET appRole=@role WHERE userId=@userId;
      ELSE INSERT dbo.Memberships(id,userId,appRole) VALUES(@id,@userId,@role);
      COMMIT;
    `, error => error ? reject(error) : resolve());
    request.addParameter('id', TYPES.UniqueIdentifier, randomUUID());
    request.addParameter('userId', TYPES.NVarChar, userId);
    request.addParameter('role', TYPES.NVarChar, role);
    connection.execSql(request);
  });
  console.log('Entitlement saved. Sign out and back in to mint updated claims. Previously issued access tokens remain valid until expiry.');
} finally { connection.close(); }
