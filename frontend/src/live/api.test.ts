import assert from 'node:assert/strict';
import test from 'node:test';
import { boundedReconnectDelay, isCurrentSocketLifecycle } from './reconnect.ts';

test('bounds reconnect attempts with exponential delays', () => {
  assert.equal(boundedReconnectDelay(0), 500);
  assert.equal(boundedReconnectDelay(1), 1000);
  assert.equal(boundedReconnectDelay(2), null);
  assert.equal(boundedReconnectDelay(3), null);
});

test('ignores stale socket closes and invalidates reconnects after unmount', () => {
  assert.equal(isCurrentSocketLifecycle(4, 4, 2, 2, false), true);
  assert.equal(isCurrentSocketLifecycle(4, 4, 1, 2, false), false);
  assert.equal(isCurrentSocketLifecycle(4, 5, 2, 2, false), false);
  assert.equal(isCurrentSocketLifecycle(4, 4, 2, 2, true), false);
});

test('StrictMode cleanup then remount admits only the new socket generation', () => {
  let generation = 7;
  let socketEpoch = 3;
  let disposed = false;
  assert.equal(isCurrentSocketLifecycle(7, generation, 3, socketEpoch, disposed), true);

  // StrictMode development cleanup invalidates pending work before re-running setup.
  disposed = true;
  generation++;
  socketEpoch++;
  assert.equal(isCurrentSocketLifecycle(7, generation, 3, socketEpoch, disposed), false);

  // Effect setup clears only the disposal marker; it does not revive stale generations.
  disposed = false;
  assert.equal(isCurrentSocketLifecycle(7, generation, 3, socketEpoch, disposed), false);
  assert.equal(isCurrentSocketLifecycle(8, generation, 4, socketEpoch, disposed), true);
});
