import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError, notFound, positiveId } from '../errors.js';

export const playRouter = Router();

const playInclude = {
  story: { select: { id: true, title: true } },
  currentScene: {
    include: { choices: { orderBy: { id: 'asc' }, select: { id: true, text: true, toSceneId: true } } },
  },
};

function presentPlay(play) {
  const scene = play.currentScene;
  return {
    id: play.id,
    story: play.story,
    storyId: play.storyId,
    currentSceneId: play.currentSceneId,
    scene,
  };
}

playRouter.post('/', async (req, res) => {
  const storyId = positiveId(req.body?.storyId, 'storyId');
  const story = notFound(await prisma.story.findUnique({ where: { id: storyId } }), 'story');
  if (!story.published || !story.startSceneId) throw new HttpError(409, 'publish the story before playing');
  const play = await prisma.playthrough.create({ data: { storyId, currentSceneId: story.startSceneId }, include: playInclude });
  res.status(201).json(presentPlay(play));
});

playRouter.get('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  const play = notFound(await prisma.playthrough.findUnique({ where: { id }, include: playInclude }), 'playthrough');
  res.json(presentPlay(play));
});

playRouter.post('/:id/choices', async (req, res) => {
  const id = positiveId(req.params.id);
  const choiceId = positiveId(req.body?.choiceId, 'choiceId');
  // The client sends only choiceId. The current scene comes from SQLite, never the browser.
  const advanced = await prisma.$transaction(async tx => {
    const play = notFound(await tx.playthrough.findUnique({ where: { id } }), 'playthrough');
    const choice = await tx.choice.findUnique({ where: { id: choiceId }, include: { toScene: true } });
    if (!choice || choice.fromSceneId !== play.currentSceneId || choice.toScene.storyId !== play.storyId) {
      throw new HttpError(409, 'illegal move: this choice does not leave your current scene');
    }
    // Optimistic guard: two simultaneous clicks cannot silently overwrite each other.
    const result = await tx.playthrough.updateMany({
      where: { id, currentSceneId: play.currentSceneId },
      data: { currentSceneId: choice.toSceneId },
    });
    if (result.count !== 1) throw new HttpError(409, 'playthrough changed; refresh and try again');
    return tx.playthrough.findUnique({ where: { id }, include: playInclude });
  });
  res.json(presentPlay(advanced));
});
