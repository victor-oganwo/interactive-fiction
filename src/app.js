import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { storyRouter, sceneRouter } from './routes/stories.js';
import { choiceRouter, sceneChoiceRouter } from './routes/choices.js';
import { playRouter } from './routes/plays.js';
import { errorMiddleware } from './errors.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/stories', storyRouter);
app.use('/api/scenes', sceneChoiceRouter);
app.use('/api/scenes', sceneRouter);
app.use('/api/choices', choiceRouter);
app.use('/api/plays', playRouter);

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '../public');
app.use(express.static(publicDir));
app.get('/', (req, res) => res.sendFile(join(publicDir, 'index.html')));

// Keep these LAST: not-found routes before centralized error middleware.
app.use((req, res) => res.status(404).json({ error: 'route not found' }));
app.use(errorMiddleware);

export { app };
