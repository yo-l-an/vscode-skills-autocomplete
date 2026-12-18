'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createIndex } = require('../../src/skills/cache');

test('focus changes only invalidate the cache, scans run on demand', async () => {
  let time = 0;
  let scans = 0;
  const index = createIndex(async () => ['/' + ++scans], () => time);
  index.onFocus();
  assert.equal(scans, 0);
  assert.deepEqual(await index.get(), ['/1']);
  time = 4999;
  index.onFocus();
  assert.deepEqual(index.get(), ['/1']);
  for (let i = 0; i < 20; i++) {
    time += 6000;
    index.onFocus();
  }
  assert.equal(scans, 1);
  assert.deepEqual(await index.get(), ['/2']);
  time += 5000;
  index.onFocus();
  assert.deepEqual(await index.get(), ['/3']);
  time += 29999;
  assert.deepEqual(index.get(), ['/3']);
  time++;
  assert.deepEqual(await index.get(), ['/4']);
});

test('concurrent requests share one scan and failures preserve previous results', async () => {
  let calls = 0;
  const index = createIndex(async () => {
    if (++calls === 2) throw new Error('unavailable');
    return ['/skill' + calls];
  });
  const first = index.get();
  assert.equal(index.refresh(), first);
  const cached = await first;
  for (let i = 0; i < 1000; i++) assert.equal(index.get(), cached);
  assert.equal(calls, 1);
  const failed = index.refresh();
  assert.equal(index.get(), cached);
  await assert.rejects(failed, /unavailable/);
  assert.equal(index.get(), cached);
  assert.deepEqual(await index.refresh(), ['/skill3']);
});
