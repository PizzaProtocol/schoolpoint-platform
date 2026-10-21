import express from 'express';
import type { Express } from 'express';
import cors from 'cors';
import { renderPdf } from './pdfRenderer.js';
import { buildContentDisposition } from './contentDisposition.js';
import { buildCorsOptions, resolveAllowedOrigins } from './corsConfig.js';

export interface CreateAppOptions {
  /**
   * Allowed browser origins. Defaults to the configured list
   * (`CORS_ORIGINS`, see `renderer-service/.env`).
   */
  allowedOrigins?: readonly string[];
}

/**
 * Builds the renderer application.
 *
 * The app is created separately from the process bootstrap so that the HTTP
 * contract (CORS preflight, health check, PDF render) can be exercised in
 * tests without binding a fixed port.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const allowedOrigins = options.allowedOrigins ?? resolveAllowedOrigins();
  const app = express();

  app.use(cors(buildCorsOptions(allowedOrigins)));

  app.use(express.json({ limit: '10mb' }));

  // Concurrency limit — must be registered BEFORE routes
  let activeRequests = 0;
  const MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT ?? '3', 10);

  app.use((_req, res, next) => {
    if (activeRequests >= MAX_CONCURRENT) {
      res.status(429).json({ message: 'Too many concurrent render requests' });
      return;
    }
    activeRequests++;
    res.on('finish', () => {
      activeRequests--;
    });
    next();
  });

  // Health check
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'renderer-service' });
  });

  // PDF render endpoint
  app.post('/render/pdf', async (req, res) => {
    try {
      const { html, filename } = req.body;

      if (!html || typeof html !== 'string') {
        res.status(400).json({ message: 'html is required' });
        return;
      }

      if (html.length > 10 * 1024 * 1024) {
        res.status(413).json({ message: 'HTML too large (max 10MB)' });
        return;
      }

      const pdfBuffer = await renderPdf(html);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', buildContentDisposition(filename));
      res.send(pdfBuffer);
    } catch (err) {
      console.error('PDF render error:', err);
      res.status(500).json({
        message: err instanceof Error ? err.message : 'PDF generation failed',
      });
    }
  });

  return app;
}
