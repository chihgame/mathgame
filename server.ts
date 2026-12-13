import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GALLERY_OVERRIDES_FILE = path.resolve(__dirname, 'data', 'gallery_overrides.json');
const GALLERY_PASSCODE = 'abcc';

async function readServerGalleryOverrides(): Promise<{
  initialized: boolean;
  overrides: Record<string, unknown>;
}> {
  try {
    const raw = await fs.readFile(GALLERY_OVERRIDES_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { initialized: true, overrides: parsed as Record<string, unknown> };
    }
    return { initialized: true, overrides: {} };
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return { initialized: false, overrides: {} };
    }
    return { initialized: false, overrides: {} };
  }
}

async function writeServerGalleryOverrides(overrides: Record<string, unknown>): Promise<void> {
  await fs.mkdir(path.dirname(GALLERY_OVERRIDES_FILE), { recursive: true });
  await fs.writeFile(GALLERY_OVERRIDES_FILE, JSON.stringify(overrides, null, 2), 'utf8');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/gallery-overrides', async (_req, res) => {
    const data = await readServerGalleryOverrides();
    res.json(data);
  });

  app.put('/api/gallery-overrides', async (req, res) => {
    const passcode = req.header('x-gallery-passcode');
    if (passcode !== GALLERY_PASSCODE) {
      res.status(403).json({ error: '藝廊授權驗證失敗' });
      return;
    }
    const payload = req.body?.overrides;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ error: '無效的藝廊設定資料' });
      return;
    }
    try {
      await writeServerGalleryOverrides(payload as Record<string, unknown>);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: '寫入伺服器圖庫設定失敗' });
    }
  });

  app.delete('/api/gallery-overrides', async (req, res) => {
    const passcode = req.header('x-gallery-passcode');
    if (passcode !== GALLERY_PASSCODE) {
      res.status(403).json({ error: '藝廊授權驗證失敗' });
      return;
    }
    try {
      await writeServerGalleryOverrides({});
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: '重設伺服器圖庫設定失敗' });
    }
  });

  // Explicitly serve src/assets so image requests never 404 or return index.html
  const srcAssetsPath = path.resolve(__dirname, 'src', 'assets');
  app.use('/src/assets', express.static(srcAssetsPath));
  app.use('/mathgame/src/assets', express.static(srcAssetsPath));

  const server = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use('/mathgame', express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
