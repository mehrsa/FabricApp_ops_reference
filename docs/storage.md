# Private document storage

[Home](../README.md) · [Previous: Orders](orders.md) · [Next: Administration](administration.md)

## What you will learn

**Document locker** stores files through Rayfin Storage in workload-managed OneLake. It is distinct from SQL records and from the Lakehouse SQL connector.

## Behavior and boundaries

The locker supports upload, paginated listing, download, and confirmed deletion. The app limits a file to **10 MB** and assigns a UUID-prefixed sanitized name. Downloads use attachment disposition and private/no-store caching.

Every user's files remain owner-only, **including for administrators**. Neither assistant receives document contents. Uploading a file does not attach it to an order or add it to a model's grounding context.

Read `packages\frontend\src\components\files.tsx` and `packages\storage\rayfin\storage` for the UI and folder policy.

Storage is remote-only and is not available in every Fabric environment. If the environment reports it unavailable, stop and resolve support; do not silently introduce another upload backend.

## Exercise: round-trip a harmless file

**Scenario:** a Contoso coordinator needs to keep delivery instructions privately. Sign in to an app with Storage enabled. The file stays in the coordinator's locker; it is not attached to an order or supplied to AI. A second test account and a test administrator are needed for the access comparison.

1. Create a small local text file containing only `Contoso Operations training file`.
2. Upload it through **Document locker**, then reload.
3. Download the listed file and compare its bytes with the original.
4. Sign in as another test user in a separate browser profile and verify the file is not listed. Repeat with a test administrator.
5. Return to the owner, delete the file, confirm the prompt, and reload.

**Expected result:** the downloaded bytes match; the list survives reload; other users and administrators do not inherit access; deletion persists. For backend permission validation, test list/download/delete denials, not just the visible table.

## Troubleshooting

Check the selected deployment, enabled Storage service, and owner session. The deployment wrapper applies Storage twice and requires **No changes detected** on the second apply, but that checks configuration repeatability, not the complete file round trip.
