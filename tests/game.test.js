import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';

function advanceUntil(game, predicate, budget = 100) {
  for (let t = 0; t <= budget && !predicate(game.state) && game.state.phase === 'playing'; t += .1) {
    game.step(.1);
  }
  assert.ok(predicate(game.state), 'Expected to reach target state before budget elapsed');
}

test('ready state is stable; time and power freeze on pause', () => {
  const game = createGame({ seed: 8 });
  const state = game.state;
  const before = state.eventId;
  assert.equal(game.action('view', 2), false);
  assert.equal(game.start(), true);
  assert.ok(state.eventId > before);
  assert.equal(game.start(), false);
  game.step(2);
  assert.equal(game.action('pause'), true);
  const time = state.time;
  const power = state.power;
  game.step(20);
  assert.equal(state.time, time);
  assert.equal(state.power, power);
  assert.equal(game.action('shutter'), false);
  assert.equal(game.action('pause'), true);
  game.step(1);
  assert.ok(state.time > time && state.power < power);
  const eventBeforeReset = state.eventId;
  assert.strictEqual(game.reset(), state);
  assert.equal(state.phase, 'ready');
  assert.equal(state.eventId, eventBeforeReset);
});

test('same explicit seed reproduces the first modeled incident', () => {
  const game = createGame({ seed: 441 });
  game.start();
  game.step(6.1);
  const observed = { ...game.state.anomaly };
  assert.ok([1, 2, 3].includes(observed.cam));
  assert.ok(['missing', 'moved'].includes(observed.kind));
  game.reset();
  game.start();
  game.step(6.1);
  assert.deepEqual(game.state.anomaly, observed);
});

test('only the affected feed accepts a report; guessing costs charge', () => {
  const game = createGame({ seed: 0 });
  game.start();
  game.step(6.1);
  const incident = game.state.anomaly;
  const incorrect = (incident.cam % 3) + 1;
  assert.equal(game.action('report'), false, 'booth reports are rejected');
  game.action('view', incorrect);
  const before = game.state.power;
  assert.equal(game.action('report'), true);
  assert.equal(game.state.event, 'wrong');
  assert.equal(game.state.power, before - 5);
  assert.strictEqual(game.state.anomaly, incident);
  game.action('view', incident.cam);
  assert.equal(game.action('report'), false, 'report cooldown applies across feeds');
  game.step(1.7);
  assert.equal(game.action('report'), true);
  assert.equal(game.state.cleared, 1);
  assert.equal(game.state.anomaly, null);
  assert.equal(game.state.event, 'report');
});

test('open booth loses to doorstep threat after a telegraphed deadline', () => {
  const game = createGame({ seed: 0 });
  game.start();
  advanceUntil(game, state => state.threat === 4);
  assert.ok(game.state.doorTime > 5);
  assert.ok(game.state.warning);
  game.step(2);
  assert.equal(game.state.phase, 'playing');
  game.step(4);
  assert.equal(game.state.phase, 'lost');
  assert.equal(game.state.loss, 'breach');
});

test('shutter works at booth only, repels the threat, and drains extra power', () => {
  const game = createGame({ seed: 0 });
  game.start();
  game.action('view', 1);
  assert.equal(game.action('shutter'), false);
  advanceUntil(game, state => state.threat === 4);
  game.action('view', 0);
  assert.equal(game.action('shutter'), true);
  const before = game.state.power;
  game.step(1.2);
  assert.equal(game.state.phase, 'playing');
  assert.equal(game.state.threat, 0);
  assert.equal(game.state.event, 'repel');
  assert.ok(before - game.state.power > 5);
  assert.equal(game.action('shutter'), true);
  assert.equal(game.state.shutter, false);
});

test('a successful shift can finish after four distinct consecutive incidents', () => {
  const game = createGame({ seed: 4865, difficulty: 'hard' });
  game.start();
  let examined = 0;
  let previous = 0;
  let repelled = false;
  for (let i = 0; i < 1000 && game.state.phase === 'playing'; i++) {
    game.step(.1);
    const state = game.state;
    if (state.threat === 4 && !state.shutter) {
      game.action('view', 0);
      assert.equal(game.action('shutter'), true);
    } else if (state.threat === 0 && state.shutter) {
      repelled = true;
      assert.equal(game.action('shutter'), true);
    } else if (state.anomaly && state.incident > examined && !state.shutter) {
      examined = state.incident;
      assert.notEqual(state.anomaly.cam, previous);
      previous = state.anomaly.cam;
      game.action('view', previous);
      game.action('report');
    }
  }
  assert.equal(game.state.phase, 'won');
  assert.equal(game.state.cleared, 4);
  assert.equal(game.state.loss, null);
  assert.ok(repelled);
});

test('leaving the shutter closed exhausts the battery', () => {
  const game = createGame({ seed: 132, difficulty: 'easy' });
  game.start();
  game.action('shutter');
  game.step(100);
  assert.equal(game.state.phase, 'lost');
  assert.equal(game.state.loss, 'power');
  assert.equal(game.state.power, 0);
});

test('running out the clock after repelling threats yields a distinct loss', () => {
  const game = createGame({ seed: 113 });
  game.start();
  for (let i = 0; i < 1000 && game.state.phase === 'playing'; i++) {
    game.step(.1);
    const state = game.state;
    if (state.threat === 4 && !state.shutter) game.action('shutter');
    if (state.threat === 0 && state.shutter) game.action('shutter');
  }
  assert.equal(game.state.phase, 'lost');
  assert.equal(game.state.loss, 'time');
  assert.equal(game.state.progress, 1);
});
