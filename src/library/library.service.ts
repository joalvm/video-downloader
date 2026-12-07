import { readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import LibraryItemNotFoundError from '@/errors/library-item-not-found.error';
import { library } from '@/library';
import { ItemMetadata, LibraryFormat, LibraryItem } from '@/library/library.types';
import logger from '@/shared/logger';
import VideoInfo from '@/shared/types/video-info.type';
import { fetchImage, imageToJpeg, mediaFrameToJpeg } from '@/shared/utils/thumbnail.util';
import videoDownload from '@/shared/utils/video-download.util';
import videoInfo from '@/shared/utils/video-info.util';

const pendingFiles = new Map<string, Promise<LibraryItem>>();
const pendingThumbnails = new Map<string, Promise<string | null>>();

function toMetadata(info: VideoInfo, requestedUrl: string): ItemMetadata {
    return {
        extractorKey: info.extractor_key,
        mediaId: info.id,
        sourceUrl: info.webpage_url ?? info.original_url ?? requestedUrl,
        title: info.title,
        description: info.description,
        uploader: info.uploader,
        uploaderUrl: info.uploader_url,
        extractor: info.extractor,
        duration: info.duration,
        liveStatus: info.live_status,
        remoteThumbnail: info.thumbnail,
    };
}

/**
 * Returns the items for a URL: from the library when it was already searched, otherwise
 * queries yt-dlp and stores the result.
 */
export async function lookup(url: string): Promise<LibraryItem[]> {
    const cached = library.getQuery(url);

    if (cached) {
        const touched = await Promise.all(cached.map((item) => library.touch(item.id)));

        return touched.filter((item) => item !== undefined);
    }

    const items: LibraryItem[] = [];

    for (const info of await videoInfo(url)) {
        items.push(await library.upsert(toMetadata(info, url)));
    }

    await library.setQuery(url, [...new Set(items.map((item) => item.id))]);

    return items;
}

/**
 * Makes sure the file of `format` is stored for the item, downloading it with yt-dlp when needed.
 * Concurrent calls for the same item and format share the same download.
 */
export function ensureFile(id: string, format: LibraryFormat): Promise<LibraryItem> {
    const item = library.get(id);

    if (!item) {
        return Promise.reject(new LibraryItemNotFoundError());
    }

    if (library.filePath(id, format)) {
        return library.touch(id).then((touched) => touched ?? item);
    }

    const key = `${id}:${format}`;
    let pending = pendingFiles.get(key);

    if (!pending) {
        pending = downloadIntoLibrary(item, format).finally(() => pendingFiles.delete(key));
        pendingFiles.set(key, pending);
    }

    return pending;
}

async function downloadIntoLibrary(item: LibraryItem, format: LibraryFormat): Promise<LibraryItem> {
    await library.touch(item.id);

    const tempDir = await library.createTempDir();

    try {
        const filepath = await videoDownload(item.sourceUrl, tempDir, format);
        const updated = await library.addFile(item.id, format, filepath);

        logger.info(`Guardado ${item.id} (${format}): ${updated.files[format]?.filename}`);

        if (!updated.hasThumbnail) {
            await ensureThumbnail(item.id);
        }

        return library.get(item.id) ?? updated;
    } finally {
        await rm(tempDir, { recursive: true, force: true });
    }
}

/**
 * Returns the path of the item thumbnail, creating it on first use: the remote thumbnail
 * (converted to JPEG) or, if there is none, a frame of a stored file generated with ffmpeg.
 */
export function ensureThumbnail(id: string): Promise<string | null> {
    const item = library.get(id);

    if (!item) {
        return Promise.resolve(null);
    }

    const path = library.thumbnailPath(id);

    if (item.hasThumbnail && existsSync(path)) {
        return Promise.resolve(path);
    }

    let pending = pendingThumbnails.get(id);

    if (!pending) {
        pending = createThumbnail(item)
            .catch((error: unknown) => {
                logger.warn(`No se pudo crear la miniatura de ${id}: ${String(error)}`);

                return null;
            })
            .finally(() => pendingThumbnails.delete(id));
        pendingThumbnails.set(id, pending);
    }

    return pending;
}

async function createThumbnail(item: LibraryItem): Promise<string | null> {
    const tempDir = await library.createTempDir();
    const output = join(tempDir, 'thumbnail.jpg');

    try {
        if (item.remoteThumbnail) {
            const image = await fetchImage(item.remoteThumbnail);

            if (image) {
                const raw = join(tempDir, 'remote');

                await writeFile(raw, image);
                // If ffmpeg cannot convert it, keep the original bytes (browsers sniff images).
                await library.setThumbnail(item.id, (await imageToJpeg(raw, output)) ? await readFile(output) : image);

                return library.thumbnailPath(item.id);
            }
        }

        for (const format of ['video_audio', 'video', 'audio'] as const) {
            const media = library.filePath(item.id, format);

            if (media && (await mediaFrameToJpeg(media, output))) {
                await library.setThumbnail(item.id, await readFile(output));

                return library.thumbnailPath(item.id);
            }
        }

        return null;
    } finally {
        await rm(tempDir, { recursive: true, force: true });
    }
}
