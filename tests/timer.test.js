import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTime, formatTime, idleState, start, pause, remaining, advance, restore } from '../timer-core.js';

test('existing Korean, colon and minute input formats remain supported', () => {
  for (const [input, seconds] of [['10분', 600], ['1시간 30분', 5400], ['90초', 90], ['01:30', 90], ['1:02:03', 3723], ['10', 600], ['1.5', 90], ['24시간', 86400]]) assert.equal(parseTime(input), seconds, input);
});
test('rejects partial, negative, malformed and excessive input', () => {
  for (const input of ['', '-10분', 'abc10분', '1:70', '1:60:00', '::', '0', 'Infinity', '25시간', '1분 2분', '1.5분', '1:2:3:4']) assert.equal(parseTime(input), 0, input);
});
test('background suspension is counted without any callbacks', () => {
  const s = start(idleState(600000), 1000000);
  assert.equal(remaining(s, 1245123), 354877);
  assert.equal(remaining(s, 1700000), 0);
  assert.equal(advance(s, 1700000).phase, 'finished');
});
test('refresh/reopen restores an active deadline and expired state', () => {
  const raw = JSON.stringify(start(idleState(600000), 1000000));
  assert.equal(remaining(restore(raw, 1300000), 1300000), 300000);
  assert.equal(restore(raw, 1700000).phase, 'finished');
});
test('pause preserves subsecond time and resume excludes pause duration', () => {
  const p = pause(start(idleState(10000), 100000), 102345);
  assert.equal(p.remainingMs, 7655);
  assert.equal(remaining(p, 500000), 7655);
  assert.equal(remaining(start(p, 500000), 502000), 5655);
  assert.equal(restore(JSON.stringify(p), 500000).phase, 'paused');
});
test('reset and rapid restarts only produce one current deadline', () => {
  const reset = idleState(10000);
  const s = start(start(reset, 100000), 101000);
  assert.equal(s.endsAt, 111000);
  assert.equal(remaining(reset, 900000), 10000);
  assert.equal(pause(s, 111001).phase, 'finished');
});
test('display uses ceiling and finishes at zero', () => {
  assert.equal(formatTime(1), '00:01');
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(3661000), '01:01:01');
});
test('corrupt saved values never create invalid timers', () => {
  for (const raw of ['broken', 'null', '{}', JSON.stringify({ ...idleState(), durationMs: Infinity }), JSON.stringify({ ...idleState(), phase: 'running', endsAt: null }), JSON.stringify({ ...idleState(), phase: 'paused', remainingMs: 0 })]) assert.equal(restore(raw), null);
});
