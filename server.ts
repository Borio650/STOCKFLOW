import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleSendVerificationCode,
  handleVerifyVerificationCode,
} from './server/emailVerification.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: 'Requête JSON invalide.' });
      return;
    }
    next(err);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/auth/send-verification-code', async (req: Request, res: Response) => {
    try {
      const result = await handleSendVerificationCode({
        authHeader: req.headers.authorization,
        body: req.body,
        clientIp: req.ip,
      });
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error('send-verification-code error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: "Impossible d'envoyer le code de vérification." });
    }
  });

  app.post('/api/auth/verify-verification-code', async (req: Request, res: Response) => {
    try {
      const result = await handleVerifyVerificationCode({
        authHeader: req.headers.authorization,
        body: req.body,
      });
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error('verify-verification-code error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Impossible de vérifier le code.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Point d’accès introuvable.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`STOCKFLOW server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
