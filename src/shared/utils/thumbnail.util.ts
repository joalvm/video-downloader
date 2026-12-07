import { execFile } from 'node:child_process';

import validateUrl from '@/shared/utils/validate-url.util';

const FETCH_TIMEOUT_MS = 15_000;
const FFMPEG_TIMEOUT_MS = 60_000;
// Keep thumbnails small: max 640px wide, even height.
const SCALE = "scale='min(640,iw)':-2";

/**
 * Downloads a remote image. Returns null when the URL is not an image or cannot be fetched.
 */
export async function fetchImage(url: string): Promise<Buffer | null> {
    if (!validateUrl(url)) {
        return null;
    }

    try {
        const response = await fetch(url, {
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
            headers: { Accept: 'image/avif,image/webp,image/*;q=0.8' },
        });
        const contentType = response.headers.get('content-type') ?? '';

        if (!response.ok || !contentType.startsWith('image/')) {
            await response.body?.cancel();

            return null;
        }

        const data = Buffer.from(await response.arrayBuffer());

        return data.length ? data : null;
    } catch {
        return null;
    }
}

function ffmpeg(args: string[]): Promise<boolean> {
    return new Promise((resolve) => {
        execFile(
            process.env.FFMPEG_PATH || 'ffmpeg',
            ['-hide_banner', '-loglevel', 'error', '-y', ...args],
            { timeout: FFMPEG_TIMEOUT_MS, windowsHide: true },
            (error) => resolve(!error),
        );
    });
}

/**
 * Converts any image (webp, png, avif...) to a resized JPEG.
 */
export function imageToJpeg(input: string, output: string): Promise<boolean> {
    return ffmpeg(['-i', input, '-frames:v', '1', '-vf', SCALE, '-q:v', '3', '-f', 'image2', output]);
}

/**
 * Picks a representative frame of a video (or the cover art of an audio file) as JPEG.
 */
export function mediaFrameToJpeg(input: string, output: string): Promise<boolean> {
    return ffmpeg(['-i', input, '-frames:v', '1', '-vf', `thumbnail,${SCALE}`, '-q:v', '3', '-f', 'image2', output]);
}
