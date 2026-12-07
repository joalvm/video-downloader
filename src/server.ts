#!/usr/bin/env node

import '@/env';

import http from 'node:http';

import app from '@/app';
import { library } from '@/library';
import logger from '@/shared/logger';
import normalizePort from '@/shared/utils/normalize-port.util';

const DEFAULT_PORT = 3000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const port = normalizePort(process.env.APP_PORT || DEFAULT_PORT);

app.set('port', port);

const server = http.createServer(app);

async function cleanupLibrary() {
    try {
        const removed = await library.cleanup();

        if (removed) {
            logger.info(`Biblioteca: ${removed} elemento(s) expirado(s) eliminado(s)`);
        }
    } catch (error) {
        logger.error(error);
    }
}

async function start() {
    await library.init();
    await cleanupLibrary();

    logger.info(`Biblioteca: ${library.list().length} elemento(s) cargado(s)`);

    setInterval(() => void cleanupLibrary(), CLEANUP_INTERVAL_MS).unref();

    server.listen(port);
}

start().catch((error: unknown) => {
    logger.error(error);
    process.exit(1);
});

type ErrnoException = Error & {
    code?: string;
    syscall?: string;
};

server.on('error', (error: ErrnoException) => {
    if (error.syscall !== 'listen') {
        throw error;
    }

    const bind = typeof port === 'string' ? `Pipe ${port}` : `Port ${port}`;

    if (error.code === 'EACCES') {
        logger.error(`${bind} requiere privilegios elevados.`);
        process.exit(1);
    } else if (error.code === 'EADDRINUSE') {
        logger.error(`${bind} está en uso.`);
        process.exit(1);
    } else {
        throw error;
    }
});

server.on('listening', () => {
    const addr = server.address();
    const bind = typeof addr === 'string' ? `pipe ${addr}` : `port ${addr?.port}`;

    logger.info(`Listening on ${bind} (${process.env.NODE_ENV})`);
});

function shutdown(signal: NodeJS.Signals) {
    logger.info(`${signal} recibido, cerrando servidor...`);

    server.close(() => {
        logger.info('Servidor cerrado');
        process.exit(0);
    });

    server.closeIdleConnections();

    // Force exit if active downloads keep the server open.
    setTimeout(() => process.exit(0), 10_000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
