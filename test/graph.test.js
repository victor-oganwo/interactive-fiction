import test from 'node:test';
import assert from 'node:assert/strict';
import { validateStoryGraph } from '../src/services/graph.js';

const s = (id, title, isEnding, targets = []) => ({
  id, title, isEnding, choices: targets.map(toSceneId => ({ toSceneId })),
});

test('valid branching story can be published', () => {
  const graph = { startSceneId: 1, scenes: [s(1, 'Start', false, [2, 3]), s(2, 'Good', true), s(3, 'Bad', true)] };
  assert.deepEqual(validateStoryGraph(graph), { valid: true, details: { unreachable: [], deadEnds: [] } });
});

test('BFS reports unreachable scenes and dead ends', () => {
  const graph = { startSceneId: 1, scenes: [s(1, 'Start', false, [2]), s(2, 'Room', false), s(3, 'Hidden', true)] };
  const result = validateStoryGraph(graph);
  assert.equal(result.valid, false);
  assert.deepEqual(result.details.unreachable, [{ id: 3, title: 'Hidden' }]);
  assert.deepEqual(result.details.deadEnds, [{ id: 2, title: 'Room' }]);
});

test('cannot publish without a valid start scene', () => {
  const graph = { startSceneId: 99, scenes: [s(1, 'Ending', true)] };
  const result = validateStoryGraph(graph);
  assert.equal(result.valid, false);
  assert.match(result.details.start, /start/i);
  assert.deepEqual(result.details.unreachable, [{ id: 1, title: 'Ending' }]);
});

test('cycles do not cause infinite loops', () => {
  const graph = { startSceneId: 1, scenes: [s(1, 'A', false, [2]), s(2, 'B', false, [1])] };
  assert.equal(validateStoryGraph(graph).valid, true);
});
