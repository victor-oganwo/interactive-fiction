import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError, notFound, optionalBool, optionalText, positiveId, requiredText } from '../errors.js';
import { validateStoryGraph } from '../services/graph.js';

export const storyRouter = Router();
export const sceneRouter = Router();

const storyDetails = {
  scenes: { orderBy: { id: 'asc' }, include: { choices: { orderBy: { id: 'asc' } } } },
};

storyRouter.get('/', async (req, res) => {
  const page = req.query.page === undefined ? 1 : positiveId(req.query.page, 'page');
  const requestedPerPage = req.query.perPage === undefined ? 10 : positiveId(req.query.perPage, 'perPage');
  const perPage = Math.min(requestedPerPage, 50); // upper bound protects database
  const where = {};
  if (req.query.published !== undefined) {
    if (!['true', 'false'].includes(req.query.published)) {
      throw new HttpError(400, 'published must be true or false');
    }
    where.published = req.query.published === 'true';
  }
  if (req.query.q !== undefined) {
    if (typeof req.query.q !== 'string') throw new HttpError(400, 'q must be a string');
    where.title = { contains: req.query.q.trim() };
  }
  const [total, items] = await Promise.all([
    prisma.story.count({ where }),
    prisma.story.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * perPage, take: perPage }),
  ]);
  res.json({ items, page, perPage, total, totalPages: Math.ceil(total / perPage) });
});

storyRouter.post('/', async (req, res) => {
  const title = requiredText(req.body?.title, 'title');
  const summary = req.body?.summary === undefined ? '' : optionalText(req.body.summary, 'summary', 1000);
  const story = await prisma.story.create({ data: { title, summary } });
  res.status(201).json(story);
});

storyRouter.get('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  const story = notFound(await prisma.story.findUnique({ where: { id }, include: storyDetails }), 'story');
  res.json(story);
});

storyRouter.patch('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  notFound(await prisma.story.findUnique({ where: { id } }), 'story');
  const data = {};
  if (Object.hasOwn(req.body ?? {}, 'title')) data.title = requiredText(req.body.title, 'title');
  if (Object.hasOwn(req.body ?? {}, 'summary')) data.summary = optionalText(req.body.summary, 'summary', 1000);
  if (Object.hasOwn(req.body ?? {}, 'startSceneId')) {
    const startSceneId = req.body.startSceneId === null ? null : positiveId(req.body.startSceneId, 'startSceneId');
    if (startSceneId !== null) {
      const scene = await prisma.scene.findUnique({ where: { id: startSceneId } });
      if (!scene || scene.storyId !== id) throw new HttpError(400, 'starting scene must belong to this story');
    }
    data.startSceneId = startSceneId;
    data.published = false; // graph changes require publishing again
    data.publishedAt = null;
  }
  if (Object.keys(data).length === 0) throw new HttpError(400, 'no supported fields to update');
  res.json(await prisma.story.update({ where: { id }, data }));
});

storyRouter.delete('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  notFound(await prisma.story.findUnique({ where: { id } }), 'story');
  // Delete edges before vertices because choice destination relations use RESTRICT.
  await prisma.$transaction(async tx => {
    await tx.choice.deleteMany({ where: { OR: [{ fromScene: { storyId: id } }, { toScene: { storyId: id } }] } });
    await tx.playthrough.deleteMany({ where: { storyId: id } });
    await tx.story.delete({ where: { id } }); // scenes cascade
  });
  res.status(204).end();
});

storyRouter.post('/:id/publish', async (req, res) => {
  const id = positiveId(req.params.id);
  const story = notFound(await prisma.story.findUnique({ where: { id }, include: storyDetails }), 'story');
  const check = validateStoryGraph(story);
  if (!check.valid) throw new HttpError(409, 'this story cannot be published', check.details);
  const published = await prisma.story.update({ where: { id }, data: { published: true, publishedAt: new Date() } });
  res.json(published);
});

storyRouter.get('/:id/scenes', async (req, res) => {
  const id = positiveId(req.params.id);
  notFound(await prisma.story.findUnique({ where: { id } }), 'story');
  res.json(await prisma.scene.findMany({ where: { storyId: id }, orderBy: { id: 'asc' }, include: { choices: true } }));
});

storyRouter.post('/:id/scenes', async (req, res) => {
  const storyId = positiveId(req.params.id);
  notFound(await prisma.story.findUnique({ where: { id: storyId } }), 'story');
  const title = requiredText(req.body?.title, 'title');
  const body = req.body?.body === undefined ? '' : optionalText(req.body.body, 'body');
  const isEnding = req.body?.isEnding === undefined ? false : optionalBool(req.body.isEnding, 'isEnding');
  const scene = await prisma.$transaction(async tx => {
    const result = await tx.scene.create({ data: { storyId, title, body, isEnding } });
    await tx.story.update({ where: { id: storyId }, data: { published: false, publishedAt: null } });
    return result;
  });
  res.status(201).json(scene);
});

sceneRouter.get('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  const scene = notFound(await prisma.scene.findUnique({ where: { id }, include: { choices: { include: { toScene: { select: { id: true, title: true } } } }, story: { select: { id: true, title: true, startSceneId: true } } } }), 'scene');
  res.json(scene);
});

sceneRouter.patch('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  const scene = notFound(await prisma.scene.findUnique({ where: { id } }), 'scene');
  const data = {};
  if (Object.hasOwn(req.body ?? {}, 'title')) data.title = requiredText(req.body.title, 'title');
  if (Object.hasOwn(req.body ?? {}, 'body')) data.body = optionalText(req.body.body, 'body');
  if (Object.hasOwn(req.body ?? {}, 'isEnding')) data.isEnding = optionalBool(req.body.isEnding, 'isEnding');
  if (Object.keys(data).length === 0) throw new HttpError(400, 'no supported fields to update');
  const updated = await prisma.$transaction(async tx => {
    const result = await tx.scene.update({ where: { id }, data });
    await tx.story.update({ where: { id: scene.storyId }, data: { published: false, publishedAt: null } });
    return result;
  });
  res.json(updated);
});

sceneRouter.delete('/:id', async (req, res) => {
  const id = positiveId(req.params.id);
  const scene = notFound(await prisma.scene.findUnique({ where: { id } }), 'scene');
  const inbound = await prisma.choice.count({ where: { toSceneId: id } });
  if (inbound > 0) throw new HttpError(409, 'this scene is targeted by choices; delete those choices first');
  const active = await prisma.playthrough.count({ where: { currentSceneId: id } });
  if (active > 0) throw new HttpError(409, 'this scene is used by a playthrough; delete the story or keep the scene');
  await prisma.$transaction(async tx => {
    await tx.scene.delete({ where: { id } }); // outgoing edges cascade
    await tx.story.update({ where: { id: scene.storyId }, data: { published: false, publishedAt: null } });
  });
  res.status(204).end();
});
