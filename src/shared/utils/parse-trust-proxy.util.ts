/**
 * Converts the TRUST_PROXY env var into a value accepted by Express `trust proxy`.
 *
 * - empty / undefined -> false
 * - "true" / "false"  -> boolean
 * - "1", "2", ...     -> number of trusted hops
 * - anything else     -> passed as-is (e.g. "loopback, 10.0.0.0/8")
 */
function parseTrustProxy(value: string | undefined): boolean | number | string {
    const trimmed = value?.trim();

    if (!trimmed) {
        return false;
    }

    if (trimmed === 'true') {
        return true;
    }

    if (trimmed === 'false') {
        return false;
    }

    if (/^\d+$/.test(trimmed)) {
        return Number(trimmed);
    }

    return trimmed;
}

export default parseTrustProxy;
