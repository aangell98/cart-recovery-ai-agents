import assert from 'node:assert/strict';
import test from 'node:test';
import { publicAsset } from './brand.ts';

test('resolves public assets under the configured GitHub Pages base path', () => {
  assert.equal(
    publicAsset('/brand-logo.svg', '/cart-recovery-ai-agents/'),
    '/cart-recovery-ai-agents/brand-logo.svg',
  );
  assert.equal(
    publicAsset('logos/functions.svg', '/cart-recovery-ai-agents'),
    '/cart-recovery-ai-agents/logos/functions.svg',
  );
});
