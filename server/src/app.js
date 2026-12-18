import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { projectsRouter } from './routes/projects.js';
import { plansRouter } from './routes/plans.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    if (!dbReady) {
      return res.status(503).json({
        error: {
          code: 'DB_UNAVAILABLE',
          message: 'Database connection is not ready.',
          details: [],
        },
      });
    }
    return res.status(200).json({
      data: {
        status: 'ok',
        database: 'connected',
      },
    });
  });

  app.use('/api/projects', projectsRouter);
  app.use('/api/plans', plansRouter);

  // Central error handler
  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body.',
          details: [],
        },
      });
    }

    const status = err.status || 500;
    const code = err.code || (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
    const message = status === 500 ? 'An unexpected server error occurred.' : err.message;
    const details = Array.isArray(err.details) ? err.details : [];

    if (status === 500) {
      console.error('Unhandled server error:', err);
    }

    return res.status(status).json({
      error: {
        code,
        message,
        details,
      },
    });
  });

  return app;
}
