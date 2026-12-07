import { execFile } from 'node:child_process';

import YtDlpError from '@/errors/yt-dlp.error';
import YtDlpNotInstalledError from '@/errors/yt-dlp-not-installed.error';
import YtDlpTimeoutError from '@/errors/yt-dlp-timeout.error';
import logger from '@/shared/logger';

const MAX_BUFFER = 64 * 1024 * 1024;

export interface YtDlpRunOptions {
    /** Max execution time in milliseconds. */
    timeout: number;
    /** Aborts the process (e.g. when the client disconnects). */
    signal?: AbortSignal;
}

/**
 * Options shared by every yt-dlp invocation.
 */
function baseArgs(): string[] {
    const args = [
        // Deterministic behaviour: ignore any yt-dlp.conf present on the host/container.
        '--ignore-config',
        // YouTube requires a JS runtime to solve its player challenges (yt-dlp EJS).
        // Node.js is already available in the container.
        '--js-runtimes',
        process.env.YTDLP_JS_RUNTIMES || 'node',
        '--socket-timeout',
        '30',
        '--retries',
        '5',
        '--extractor-retries',
        '3',
        '--no-progress',
    ];

    // Browser TLS/HTTP fingerprint (requires curl_cffi). Set YTDLP_IMPERSONATE= (empty) to disable.
    const impersonate = process.env.YTDLP_IMPERSONATE ?? 'chrome';

    if (impersonate) {
        args.push('--impersonate', impersonate);
    }

    // Netscape cookies file, useful for age-restricted videos or "confirm you're not a bot" errors.
    if (process.env.YTDLP_COOKIES_FILE) {
        args.push('--cookies', process.env.YTDLP_COOKIES_FILE);
    }

    if (process.env.YTDLP_PROXY) {
        args.push('--proxy', process.env.YTDLP_PROXY);
    }

    return args;
}

/**
 * Runs yt-dlp with the given arguments and resolves with its stdout.
 *
 * The URL must always be passed after a `--` separator by the caller.
 */
export default function runYtDlp(args: string[], { timeout, signal }: YtDlpRunOptions): Promise<string> {
    const finalArgs = [...baseArgs(), ...args];

    logger.debug(`yt-dlp ${finalArgs.join(' ')}`);

    return new Promise((resolve, reject) => {
        execFile(
            process.env.YTDLP_PATH || 'yt-dlp',
            finalArgs,
            { encoding: 'utf8', maxBuffer: MAX_BUFFER, timeout, signal, windowsHide: true },
            (error, stdout, stderr) => {
                if (!error) {
                    resolve(stdout);

                    return;
                }

                if (error.code === 'ENOENT') {
                    reject(new YtDlpNotInstalledError());
                } else if (signal?.aborted) {
                    reject(new YtDlpError('ERROR: Operación cancelada por el cliente.', stdout));
                } else if (error.killed) {
                    reject(new YtDlpTimeoutError());
                } else {
                    logger.warn(`yt-dlp exited with code ${String(error.code)}: ${stderr.trim()}`);
                    reject(new YtDlpError(stderr, stdout));
                }
            },
        );
    });
}
