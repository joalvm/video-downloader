const ALLOWED_PROTOCOLS = ['http:', 'https:'];

export default function validateUrl(value: string): boolean {
    if (!value.trim()) {
        return false;
    }

    try {
        const { protocol } = new URL(value);

        return ALLOWED_PROTOCOLS.includes(protocol);
    } catch {
        return false;
    }
}
