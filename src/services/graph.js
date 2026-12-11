/**
 * Pure graph traversal: easy to unit test without a database.
 * A directed edge exists for every choice fromSceneId -> toSceneId.
 */
export function validateStoryGraph(story) {
  const scenes = story.scenes ?? [];
  const byId = new Map(scenes.map(scene => [scene.id, scene]));
  const visited = new Set();
  const queue = [];
  const hasStart = story.startSceneId != null && byId.has(story.startSceneId);
  if (hasStart) {
    visited.add(story.startSceneId);
    queue.push(story.startSceneId);
  }

  // BFS walks only choices which actually belong to the graph.
  for (let index = 0; index < queue.length; index++) {
    const scene = byId.get(queue[index]);
    for (const choice of scene.choices ?? []) {
      if (byId.has(choice.toSceneId) && !visited.has(choice.toSceneId)) {
        visited.add(choice.toSceneId);
        queue.push(choice.toSceneId);
      }
    }
  }

  const summarize = ({ id, title }) => ({ id, title });
  const unreachable = scenes.filter(scene => !visited.has(scene.id)).map(summarize);
  const deadEnds = scenes
    .filter(scene => !scene.isEnding && !(scene.choices?.length > 0))
    .map(summarize);
  return {
    valid: hasStart && unreachable.length === 0 && deadEnds.length === 0,
    details: {
      ...(!hasStart ? { start: 'Set a valid starting scene' } : {}),
      unreachable,
      deadEnds,
    },
  };
}
