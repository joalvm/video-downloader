/**
 * Reads a positive integer from the environment, falling back to `fallback`.
 */
export default function envInt(name: string, fallback: number): number {
    const value = Number.parseInt(process.env[name] ?? '', 10);

    return Number.isFinite(value) && value > 0 ? value : fallback;
}
