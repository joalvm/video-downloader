import { json, urlencoded, Express } from 'express';
import cookieParser from 'cookie-parser';

/**
 * Aplica los middlewares esenciales para procesar y manejar datos en Express.
 *
 * @description
 * Configura middlewares para:
 *  - Parsear datos en formato JSON y URL-encoded (limitados a 100kb).
 *  - Manejo de cookies (firmadas con APP_KEY).
 */
function parsersMiddleware(app: Express): void {
    app.use(json({ limit: '100kb' }));
    app.use(urlencoded({ extended: true, limit: '100kb' }));
    app.use(cookieParser(process.env.APP_KEY));
}

export default parsersMiddleware;
