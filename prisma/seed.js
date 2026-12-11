import { prisma } from '../src/db.js';
import { validateStoryGraph } from '../src/services/graph.js';

// Original example story (not the missing teacher-supplied seed data).
const example = [
  { title: 'Crossroads', body: 'At dusk, two paths lead into the abandoned village.', links: [['Enter the library', 1], ['Follow the garden path', 2]] },
  { title: 'Dusty Library', body: 'Books line the walls. A stairwell descends beneath your feet.', links: [['Take the stairs', 3], ['Climb the bell tower', 4]] },
  { title: 'Overgrown Garden', body: 'You hear footsteps behind the hedges.', links: [['Cross the bridge', 5], ['Follow the footsteps', 7]] },
  { title: 'Dark Cellar', body: 'A cold draught hints at a hidden way out.', links: [['Follow the draught', 6]] },
  { title: 'Clocktower', body: 'You can see the bridge far below.', links: [['Take the narrow walkway', 5]] },
  { title: 'Stone Bridge', body: 'Across the river, a gate is open.', links: [['Run to the gate', 6]] },
  { title: 'Safe Exit', body: 'You escape the village just before midnight.', isEnding: true, links: [] },
  { title: 'Lost Forever', body: 'The footsteps stop. The maze has no exit.', isEnding: true, links: [] },
];

try {
  const exists = await prisma.story.findFirst({ where: { title: 'The Midnight Village (Demo)' } });
  if (exists) { console.log('Demo story already exists.'); process.exitCode = 0; }
  else {
    const created = await prisma.$transaction(async tx => {
      const story = await tx.story.create({ data: { title: 'The Midnight Village (Demo)', summary: 'An original example with eight linked scenes.' } });
      const scenes = [];
      for (const item of example) {
        scenes.push(await tx.scene.create({ data: { storyId: story.id, title: item.title, body: item.body, isEnding: Boolean(item.isEnding) } }));
      }
      for (let source = 0; source < example.length; source++) {
        for (const [text, target] of example[source].links) {
          await tx.choice.create({ data: { fromSceneId: scenes[source].id, toSceneId: scenes[target].id, text } });
        }
      }
      await tx.story.update({ where: { id: story.id }, data: { startSceneId: scenes[0].id } });
      return story.id;
    });
    const story = await prisma.story.findUnique({ where: { id: created }, include: { scenes: { include: { choices: true } } } });
    const check = validateStoryGraph(story);
    if (!check.valid) throw new Error('Seed story invalid: ' + JSON.stringify(check.details));
    await prisma.story.update({ where: { id: created }, data: { published: true, publishedAt: new Date() } });
    console.log(`Created published demo story #${created}`);
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
