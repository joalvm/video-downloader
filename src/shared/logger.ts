import winston from 'winston';

const transports: winston.transport[] = [new winston.transports.Console()];

// Optional file log for errors (e.g. LOG_DIR=/app/logs). In Docker prefer `docker compose logs`.
if (process.env.LOG_DIR) {
    transports.push(
        new winston.transports.File({
            level: 'error',
            filename: 'error.log',
            dirname: process.env.LOG_DIR,
            maxsize: 10 * 1024 * 1024,
            maxFiles: 3,
        }),
    );
}

const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(
        winston.format.errors({ stack: true }),
        winston.format.splat(),
        winston.format.timestamp(),
        winston.format.printf(({ timestamp, level, message, stack }) => {
            return `${String(timestamp)} ${level}: ${String(stack ?? message)}`;
        }),
    ),
    transports,
});

export default logger;
