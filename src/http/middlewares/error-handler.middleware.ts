import createHttpError, { isHttpError } from 'http-errors';
import { Express, Request, Response, NextFunction } from 'express';

import logger from '@/shared/logger';

/**
 * Middleware de manejo de errores.
 *
 * Crea un manejador para rutas no encontradas (404) y gestiona de forma
 * general los errores capturados en la aplicación.
 */
function errorHandlerMiddleware(app: Express) {
    // Manejo de errores 404
    app.use((_: Request, __: Response, next: NextFunction) => {
        next(createHttpError(404, 'Recurso no encontrado'));
    });

    // Manejo general de errores
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
        // The response is already streaming (file/proxy): nothing can be sent, close the socket.
        if (res.headersSent) {
            if (!res.destroyed) {
                logger.error(err);
            }

            res.destroy();

            return;
        }

        const status = isHttpError(err) ? err.status : 500;
        const message = isHttpError(err) && err.expose ? err.message : 'Error interno del servidor';

        // Unexpected errors: log with stack. Known errors (expose = true): one-line warning.
        if (status >= 500 && !(isHttpError(err) && err.expose)) {
            logger.error(err);
        } else {
            logger.warn(`${req.method} ${req.originalUrl} -> ${status}: ${message}`);
        }

        res.status(status).json({ message });
    });
}

export default errorHandlerMiddleware;
