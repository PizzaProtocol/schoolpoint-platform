import 'dotenv/config';
import { createApp } from './app.js';
import { resolveAllowedOrigins } from './corsConfig.js';

const PORT = parseInt(process.env.PORT ?? '3001', 10);
const allowedOrigins = resolveAllowedOrigins();

// The effective allow-list is logged: a mismatch between the configured
// origins and the ones the frontend actually uses is the usual cause of a
// "blocked by CORS policy" error in the browser console.
console.log(`Renderer service: allowed CORS origins: ${allowedOrigins.join(', ')}`);

const app = createApp({ allowedOrigins });

app.listen(PORT, () => {
  console.log(`Renderer service listening on port ${PORT}`);
});
