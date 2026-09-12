import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { renderPdf } from './pdfRenderer.js';
import { buildContentDisposition } from './contentDisposition.js';

const app = express();
const PORT = parseInt(process.env.PORT ?? '3001', 10);

const allowedOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:5173')
  .split(',')
  .map(o => o.trim());

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS blocked: ${origin}`));
    }
  },
  credentials: true,
}));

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
  res.on('finish', () => { activeRequests--; });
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

app.listen(PORT, () => {
  console.log(`Renderer service listening on port ${PORT}`);
});
