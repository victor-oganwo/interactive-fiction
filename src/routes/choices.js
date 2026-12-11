import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError, notFound, positiveId, requiredText } from '../errors.js';

export const choiceRouter = Router();

export async function createChoice(req, res) {
  const fromSceneId = positiveId(req.params.id, 'fromSceneId');
  const toSceneId = positiveId(req.body?.toSceneId, 'toSceneId');
  const text = requiredText(req.body?.text, 'text', 500);
  const [source, target] = await Promise.all([
    prisma.scene.findUnique({ where: { id: fromSceneId } }),
    prisma.scene.findUnique({ where: { id: toSceneId } }),
  ]);
  notFound(source, 'source scene');
  if (!target || source.storyId !== target.storyId) {
    throw new HttpError(400, 'choice target must exist inside the same story');
  }
  const choice = await prisma.$transaction(async tx => {
    const saved = await tx.choice.create({ data: { fromSceneId, toSceneId, text } });
    await tx.story.update({ where: { id: source.storyId }, data: { published: false, publishedAt: null } });
    return saved;
  });
  res.status(201).json(choice);
}

// Mounted by sceneRouter from app.js; avoids mixing path responsibilities.
export const sceneChoiceRouter = Router();
sceneChoiceRouter.post('/:id/choices', createChoice);

choiceRouter.patch('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  const original = notFound(await prisma.choice.findUnique({ where: { id }, include: { fromScene: true } }), 'choice');
  const data = {};
  if (Object.hasOwn(req.body ?? {}, 'text')) data.text = requiredText(req.body.text, 'text', 500);
  if (Object.hasOwn(req.body ?? {}, 'toSceneId')) {
    const toSceneId = positiveId(req.body.toSceneId, 'toSceneId');
    const target = await prisma.scene.findUnique({ where: { id: toSceneId } });
    if (!target || target.storyId !== original.fromScene.storyId) {
      throw new HttpError(400, 'choice target must exist inside the same story');
    }
    data.toSceneId = toSceneId;
  }
  if (Object.keys(data).length === 0) throw new HttpError(400, 'no supported fields to update');
  const choice = await prisma.$transaction(async tx => {
    const result = await tx.choice.update({ where: { id }, data });
    await tx.story.update({ where: { id: original.fromScene.storyId }, data: { published: false, publishedAt: null } });
    return result;
  });
  res.json(choice);
});

choiceRouter.delete('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  const choice = notFound(await prisma.choice.findUnique({ where: { id }, include: { fromScene: true } }), 'choice');
  await prisma.$transaction(async tx => {
    await tx.choice.delete({ where: { id } });
    await tx.story.update({ where: { id: choice.fromScene.storyId }, data: { published: false, publishedAt: null } });
  });
  res.status(204).end();
});
