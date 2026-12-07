import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Loads the `.env` file (if present) before any other module reads `process.env`.
 *
 * Variables already defined in the environment (e.g. by Docker Compose) take precedence
 * over the values in the file.
 */
const envFile = resolve(process.cwd(), '.env');

if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
}

process.env.NODE_ENV ??= 'development';
