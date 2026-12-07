import httpError from 'http-errors';

/**
 * Error returned by yt-dlp (unsupported URL, private/unavailable video, geo-blocked, etc.).
 *
 * The message is the last `ERROR:` line printed by yt-dlp. `stdout` keeps whatever yt-dlp
 * printed before failing, so callers can use partial results (e.g. playlists with some
 * unavailable entries).
 */
class YtDlpError extends httpError.UnprocessableEntity {
    readonly stdout: string;

    constructor(stderr: string, stdout = '') {
        super(YtDlpError.extractMessage(stderr));

        this.name = 'YtDlpError';
        this.stdout = stdout;
    }

    private static extractMessage(stderr: string): string {
        const lines = stderr
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line.startsWith('ERROR:'));
        const last = lines.at(-1)?.replace(/^ERROR:\s*/, '');

        return last || 'yt-dlp no pudo procesar la URL indicada.';
    }
}

export default YtDlpError;
