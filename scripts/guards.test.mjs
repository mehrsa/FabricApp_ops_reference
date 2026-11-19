import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateFoundryConfig, validateFoundryEndpoint, validateQuestion } from '../packages/functions/src/guards.ts';

test('Foundry endpoints accept resource roots, never URL-based credential or host escapes', () => {
  assert.equal(validateFoundryEndpoint('https://demo.openai.azure.com/'), 'https://demo.openai.azure.com');
  assert.equal(validateFoundryEndpoint('https://demo.services.ai.azure.com'), 'https://demo.services.ai.azure.com');
  for (const endpoint of [
    'http://demo.openai.azure.com', 'https://demo.openai.azure.com.attacker.test',
    'https://attacker.test/demo.openai.azure.com', 'https://user:password@demo.openai.azure.com',
    'https://demo.openai.azure.com:8443', 'https://demo.openai.azure.com/openai',
    'https://demo.openai.azure.com?redirect=elsewhere', 'https://demo.openai.azure.com/#fragment',
    'UNCONFIGURED',
  ]) assert.throws(() => validateFoundryEndpoint(endpoint), endpoint);
});

test('assistant questions must contain text and stay within the server limit', () => {
  assert.equal(validateQuestion(' What orders are on hold? '), null);
  assert.equal(validateQuestion('a'.repeat(2000)), null);
  for (const question of ['', ' \n ', 'a'.repeat(2001), undefined, 42]) {
    assert.ok(validateQuestion(question));
  }
});

test('partially configured Foundry deployments fail before making any model request', () => {
  const endpoint = 'https://demo.openai.azure.com';
  for (const [deployment, key] of [
    [undefined, 'unit-test-not-a-secret'], ['UNCONFIGURED', 'unit-test-not-a-secret'],
    ['demo-model', undefined], ['demo-model', ''], ['demo-model', '   '], ['demo-model', 'UNCONFIGURED'],
    ['../other-deployment', 'unit-test-not-a-secret'],
  ]) assert.throws(() => validateFoundryConfig(endpoint, deployment, key));
  assert.equal(validateFoundryConfig(endpoint, 'demo-model', 'unit-test-not-a-secret').endpoint, endpoint);
});
