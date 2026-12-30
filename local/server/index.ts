import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { registerRoutes } from './routes.ts';
import { getDb } from './localDb.ts';
import { ensureUploadsDir } from './fileStore.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function start(): Promise<void> {
  await getDb();
  await ensureUploadsDir();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '6mb' }));

  registerRoutes(app);

  if (IS_PROD) {
    app.use(express.static(DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: ROOT_DIR,
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[CSSE-SADA local] Serveur démarré sur http://localhost:${PORT}`);
  });
}

void start();
