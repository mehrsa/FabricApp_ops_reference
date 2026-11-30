import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readWorkspaceBindings, validateWorkspaceBindings } from './workspace-bindings.mjs';

const root = new URL('../', import.meta.url);
const require = createRequire(new URL('packages/frontend/package.json', root));
const { parse } = require('yaml');
const args = process.argv.slice(2);
const workspaceId = args[args.indexOf('--workspace-id') + 1];
if (!args.includes('--workspace-id')) throw new Error('Supply --workspace-id <GUID>.');
const bindings = await readWorkspaceBindings(fileURLToPath(new URL('rayfin/.env', root)));
const config = parse(await readFile(new URL('rayfin/rayfin.yml', root), 'utf8'));
validateWorkspaceBindings(workspaceId, bindings, config.connectors || []);
console.log(`Verified all source bindings for workspace ${workspaceId}; Fabric IQ uses the same provisioned metrics model.`);
