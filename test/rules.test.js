import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, rollDie, skillCheck } from '../src/engine/rules.js';

test('rng com mesma semente repete a sequência', () => {
  const a = createRng(7), b = createRng(7);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
});

test('d20 fica entre 1 e 20 e usa todas as faces', () => {
  const rng = createRng(1);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const r = rollDie(20, rng);
    assert.ok(r >= 1 && r <= 20);
    seen.add(r);
  }
  assert.equal(seen.size, 20);
});

test('teste soma bônus do atributo e compara com a dificuldade', () => {
  const fixed = (v) => () => (v - 1) / 20; // força o d20 a cair em v
  const r = skillCheck({ attribute: 'mente', dc: 12 }, { mente: 2 }, fixed(10));
  assert.deepEqual([r.roll, r.bonus, r.total, r.success], [10, 2, 12, true]);
  assert.equal(skillCheck({ attribute: 'mente', dc: 13 }, { mente: 2 }, fixed(10)).success, false);
});

test('20 natural sempre passa e 1 natural sempre falha', () => {
  assert.equal(skillCheck({ attribute: 'forca', dc: 30 }, { forca: 0 }, () => 0.99).success, true);
  assert.equal(skillCheck({ attribute: 'forca', dc: 2 }, { forca: 3 }, () => 0).success, false);
});
