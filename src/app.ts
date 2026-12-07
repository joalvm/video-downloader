import { join } from 'node:path';

import express, { Express } from 'express';

import securityMiddleware from '@/http/middlewares/security.middleware';
import parsersMiddleware from '@/http/middlewares/parsers.middleware';
import performanceMiddleware from '@/http/middlewares/performance.middleware';
import errorHandlerMiddleware from '@/http/middlewares/error-handler.middleware';
import apiRoutes from '@/routes/api.route';
import viewsRoutes from '@/routes/views.route';
import parseTrustProxy from '@/shared/utils/parse-trust-proxy.util';

const ROOT_DIR = join(__dirname, '..');

const app: Express = express();

app.disable('x-powered-by');
app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));

// Healthcheck (before logging/rate limiting to keep logs clean).
app.get('/health', (_, res) => {
    res.json({ status: 'ok' });
});

securityMiddleware(app);
parsersMiddleware(app);
performanceMiddleware(app);

app.set('views', join(ROOT_DIR, 'views'));
app.set('view engine', 'ejs');

// Cache busting for /static assets: changes on every start (each deploy restarts the app).
app.locals.assetVersion = Date.now().toString(36);

app.use(express.static(join(ROOT_DIR, 'public'), { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

app.use(viewsRoutes);

app.use('/api', apiRoutes);

errorHandlerMiddleware(app);

export default app;
