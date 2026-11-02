import { access, constants, readFile } from 'node:fs/promises';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { authRoutes } from './auth/routes';
import { requireAuth } from './auth/session';
import { runMigrations } from './db/client';
import { env, isProd } from './env';
import { startClimateTicker } from './lib/climate';
import { startPushTicker } from './lib/push';
import { locationClimateRoutes, netatmoSyncRoutes } from './routes/climate';
import { diagnoseRoutes } from './routes/diagnose';
import { eventRoutes } from './routes/events';
import { fertilizerRoutes } from './routes/fertilizers';
import { identifyRoutes } from './routes/identify';
import { locationRoutes, zoneRoutes } from './routes/locations';
import { netatmoRoutes } from './routes/netatmo';
import { lightReadingRoutes } from './routes/lightReadings';
import { photoRoutes } from './routes/photos';
import { placementRoutes } from './routes/placement';
import { plantAiRoutes } from './routes/plantAi';
import { plantEditRoutes } from './routes/plantEdit';
import { plantPlanRoutes } from './routes/plantPlan';
import { plantRoutes } from './routes/plants';
import { potRoutes } from './routes/pots';
import { pushRoutes } from './routes/push';
import { settingsRoutes } from './routes/settings';
import { dormancySuggestionRoutes } from './routes/dormancySuggestions';
import { taskRoutes } from './routes/tasks';
import { weatherRoutes } from './routes/weather';

// '/x/*' matcher også '/x' i Hono, så dette beskytter rotrutene også
const api = new Hono()
  .get('/health', (c) => c.json({ ok: true }))
  .route('/auth', authRoutes)
  .use('/settings/*', requireAuth)
  .route('/settings', settingsRoutes)
  .use('/tasks/*', requireAuth)
  .route('/tasks', taskRoutes)
  .use('/dormancy-suggestions/*', requireAuth)
  .route('/dormancy-suggestions', dormancySuggestionRoutes)
  .use('/events/*', requireAuth)
  .route('/events', eventRoutes)
  .use('/fertilizers/*', requireAuth)
  .route('/fertilizers', fertilizerRoutes)
  .use('/photos/*', requireAuth)
  .route('/photos', photoRoutes)
  .use('/plants/*', requireAuth)
  .route('/plants', plantRoutes)
  .route('/plants', plantEditRoutes)
  .route('/plants', plantPlanRoutes)
  .route('/plants', diagnoseRoutes)
  .route('/plants', placementRoutes)
  .route('/plants', plantAiRoutes)
  .use('/identify/*', requireAuth)
  .route('/identify', identifyRoutes)
  .use('/locations/*', requireAuth)
  .route('/locations', locationRoutes)
  .route('/locations', locationClimateRoutes)
  .use('/netatmo/*', requireAuth)
  .route('/netatmo', netatmoRoutes)
  .route('/netatmo', netatmoSyncRoutes)
  .use('/zones/*', requireAuth)
  .route('/zones', zoneRoutes)
  .route('/zones', lightReadingRoutes)
  .use('/pots/*', requireAuth)
  .route('/pots', potRoutes)
  .use('/push/*', requireAuth)
  .route('/push', pushRoutes)
  .use('/weather/*', requireAuth)
  .route('/weather', weatherRoutes);

const app = new Hono();
if (!isProd) app.use(logger());
app.route('/api', api);

if (isProd) {
  // Hashede filer i /assets kan caches for alltid; index.html aldri
  app.use('/assets/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.use('/*', serveStatic({ root: './dist/client' }));
  const indexHtml = await readFile(path.resolve('dist/client/index.html'), 'utf8');
  app.get('*', (c) => {
    c.header('Cache-Control', 'no-cache');
    return c.html(indexHtml);
  });
}

if (isProd) {
  // Bildemappen må overleve deploy (som bytter ut hele app/) og være skrivbar for appen
  const imageDir = path.resolve(env.IMAGE_DIR);
  if (!path.isAbsolute(env.IMAGE_DIR) || imageDir.startsWith(path.dirname(process.cwd()) + path.sep + 'app')) {
    throw new Error(`IMAGE_DIR ('${env.IMAGE_DIR}') må være en absolutt sti utenfor app/`);
  }
  await access(imageDir, constants.W_OK).catch(() => {
    throw new Error(`IMAGE_DIR ('${imageDir}') finnes ikke eller er ikke skrivbar for appen`);
  });
}

await runMigrations(path.resolve('drizzle'));
serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`planteapp lytter på http://localhost:${info.port}`);
});
startPushTicker();
startClimateTicker();

export type ApiType = typeof api;
