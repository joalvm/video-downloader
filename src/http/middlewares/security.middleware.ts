import { randomBytes } from 'node:crypto';
import { ServerResponse } from 'node:http';

import helmet from 'helmet';
import cors from 'cors';
import { Express, Response, NextFunction } from 'express';

/**
 * Middleware de seguridad para la aplicación.
 *
 * @description
 * 1. Genera un nonce aleatorio por respuesta y lo guarda en `res.locals.nonce`.
 * 2. Configura la política de seguridad de contenido (CSP) con Helmet.
 * 3. Habilita CORS solo para los orígenes definidos en CORS_ORIGIN (por defecto, solo mismo origen).
 *
 * El rate limiting se aplica por ruta en `routes/api.route.ts`.
 */
function securityMiddleware(app: Express): void {
    const nonce = (_: unknown, res: ServerResponse) => `'nonce-${(res as Response).locals.nonce}'`;

    app.use((_, res: Response, next: NextFunction) => {
        res.locals.nonce = randomBytes(16).toString('base64');

        next();
    });

    app.use(
        helmet({
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    connectSrc: ["'self'", 'https://unpkg.com'],
                    scriptSrc: ["'self'", nonce, 'https://cdn.tailwindcss.com', 'https://unpkg.com/lucide@latest'],
                    scriptSrcElem: ["'self'", nonce, 'https://cdn.tailwindcss.com', 'https://unpkg.com/lucide@latest'],
                    styleSrc: [
                        "'self'",
                        "'unsafe-inline'", // Necesario para Tailwind (Play CDN)
                        'https://cdn.tailwindcss.com',
                    ],
                    imgSrc: ["'self'", 'data:', 'blob:'],
                    fontSrc: ["'self'", 'data:'],
                    objectSrc: ["'none'"],
                    // Only enable when the app is served over HTTPS, otherwise the browser
                    // upgrades every asset request to https:// and the page breaks.
                    upgradeInsecureRequests: process.env.CSP_UPGRADE_INSECURE_REQUESTS === 'true' ? [] : null,
                },
            },
            // HSTS only makes sense behind HTTPS.
            strictTransportSecurity: process.env.CSP_UPGRADE_INSECURE_REQUESTS === 'true',
        }),
    );

    app.use(
        cors({
            origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()) : false,
            methods: ['GET', 'POST', 'OPTIONS'],
        }),
    );
}

export default securityMiddleware;
