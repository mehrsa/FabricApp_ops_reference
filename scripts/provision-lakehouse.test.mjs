import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitForLakehouseSqlEndpoint } from './provision-lakehouse.mjs';

const ready = { properties: { sqlEndpointProperties: { id: 'endpoint-id', provisioningStatus: 'Success' } } };

test('reads fresh lakehouse metadata and returns an already provisioned endpoint without waiting', async () => {
  let reads = 0;
  const id = await waitForLakehouseSqlEndpoint(async () => { reads++; return ready; }, {
    wait: () => assert.fail('Ready endpoint must not wait'),
    log: () => assert.fail('Ready endpoint must not log a wait'),
  });
  assert.equal(id, 'endpoint-id');
  assert.equal(reads, 1);
});

test('waits through missing metadata, in-progress provisioning, and a missing ID', async () => {
  const responses = [
    {},
    { properties: { sqlEndpointProperties: null } },
    { properties: { sqlEndpointProperties: { provisioningStatus: 'InProgress', id: 'not-ready' } } },
    { properties: { sqlEndpointProperties: { provisioningStatus: 'Success' } } },
    ready,
  ];
  const waits = [];
  const logs = [];
  const id = await waitForLakehouseSqlEndpoint(async () => responses.shift(), {
    wait: async ms => waits.push(ms),
    log: message => logs.push(message),
  });
  assert.equal(id, 'endpoint-id');
  assert.equal(responses.length, 0);
  assert.deepEqual(waits, [10000, 10000, 10000, 10000]);
  assert.equal(logs.length, 1);
});

test('stops after the bounded readiness checks and explains how to resume safely', async () => {
  let reads = 0;
  let waits = 0;
  await assert.rejects(waitForLakehouseSqlEndpoint(async () => {
    reads++;
    return { properties: { sqlEndpointProperties: { provisioningStatus: 'InProgress' } } };
  }, {
    maxAttempts: 3,
    wait: async () => { waits++; },
    log: () => {},
  }), /not ready after 3 checks.*last status: InProgress.*saved \.provisioning state/);
  assert.equal(reads, 3);
  assert.equal(waits, 2);
});

test('rejects failed or unexpected provisioning states without retrying', async () => {
  for (const provisioningStatus of ['Failed', 'Unexpected']) {
    await assert.rejects(waitForLakehouseSqlEndpoint(async () => ({
      properties: { sqlEndpointProperties: { provisioningStatus, id: 'endpoint-id' } },
    }), {
      wait: () => assert.fail('Permanent failures must not retry'),
    }), /provisioning failed|unexpected provisioning status/);
  }
});

test('surfaces permission and request errors immediately rather than retrying them', async () => {
  const error = new Error('GET lakehouse: HTTP 403');
  await assert.rejects(waitForLakehouseSqlEndpoint(async () => { throw error; }, {
    wait: () => assert.fail('Request failures must not retry'),
  }), failure => failure === error);
});
