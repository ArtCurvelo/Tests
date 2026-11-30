import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractJson, normalizeTurn, normalizeWorld, SchemaError } from '../src/engine/schema.js';

const world = {
  title: 'Teste', premise: 'Um lugar.', npcs: [{ name: 'Ana', role: 'guarda' }],
  classes: [
    { name: 'Semideus', description: 'trapaça da IA', attributes: { forca: 3, agilidade: 3, mente: 3, carisma: 3 }, hp_max: 99 },
    { name: 'Comum', attributes: { forca: 1 } },
  ],
};

test('extrai JSON de dentro de bloco de código', () => {
  assert.deepEqual(extractJson('aqui:\n```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => extractJson('sem json'), SchemaError);
});

test('classes: atributos limitados a soma 4 e vida entre 6 e 14', () => {
  const w = normalizeWorld(world);
  const sum = Object.values(w.classes[0].attributes).reduce((s, v) => s + v, 0);
  assert.ok(sum <= 4, `soma ${sum}`);
  assert.equal(w.classes[0].hp_max, 14);
  assert.equal(w.classes[1].description, 'sem descrição');
});

test('mundo com menos de 2 classes é rejeitado', () => {
  assert.throws(() => normalizeWorld({ ...world, classes: [world.classes[1]] }), SchemaError);
});

test('mundo sem NPC é rejeitado', () => {
  assert.throws(() => normalizeWorld({ ...world, npcs: [] }), SchemaError);
});

test('turno: efeitos absurdos são cortados pelos limites', () => {
  const t = normalizeTurn({
    narration: 'x', options: ['a', 'b'],
    effects: { hp: -999, gold: 1e9, add_items: ['1', '2', '3', '4', '5'] },
  });
  assert.equal(t.effects.hp, -6);
  assert.equal(t.effects.gold, 100);
  assert.equal(t.effects.add_items.length, 3);
  assert.equal(t.speaker, 'Narrador');
});

test('turno: check com atributo inventado é descartado e CD é limitada', () => {
  const t = normalizeTurn({
    narration: 'x',
    options: [{ text: 'a', check: { attribute: 'magia', dc: 10 } }, { text: 'b', check: { attribute: 'Forca', dc: 50 } }],
  });
  assert.equal(t.options[0].check, null);
  assert.deepEqual(t.options[1].check, { attribute: 'forca', dc: 20 });
});

test('turno: precisa de 2 opções, a não ser que seja o fim', () => {
  assert.throws(() => normalizeTurn({ narration: 'x', options: ['só uma'] }), SchemaError);
  assert.equal(normalizeTurn({ narration: 'fim', options: [], game_over: true }).game_over, true);
});
