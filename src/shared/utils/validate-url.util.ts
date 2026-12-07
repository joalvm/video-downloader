const ALLOWED_PROTOCOLS = ['http:', 'https:'];

/**
 * Returns true when the value is an absolute http(s) URL.
 *
 * Besides validating input, this guarantees the value can never be interpreted
 * as a command-line option by yt-dlp (it cannot start with "-").
 */
export default function validateUrl(value: unknown): value is string {
    if (typeof value !== 'string' || !value.trim() || value.length > 2048) {
        return false;
    }

    try {
        const { protocol } = new URL(value);

        return ALLOWED_PROTOCOLS.includes(protocol);
    } catch {
        return false;
    }
}
