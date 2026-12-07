import { Request, Response } from 'express';

import InvalidFormatError from '@/errors/invalid-format.error';
import LibraryItemNotFoundError from '@/errors/library-item-not-found.error';
import { library } from '@/library';
import { ensureFile, ensureThumbnail } from '@/library/library.service';
import { LibraryFormat } from '@/library/library.types';
import { isVideoFormat } from '@/shared/types/video-format.type';

export type ItemRequest = Request<{ id: string }>;
export type FileRequest = Request<{ id: string; format: string }>;
export type DownloadRequest = Request<{ id: string }, unknown, { format?: unknown } | undefined>;

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function parseId(id: string): string {
    if (!ID_PATTERN.test(id)) {
        throw new LibraryItemNotFoundError();
    }

    return id;
}

function parseFormat(format: unknown): LibraryFormat {
    if (!isVideoFormat(format)) {
        throw new InvalidFormatError();
    }

    return format;
}

function fileUrl(id: string, format: LibraryFormat): string {
    return `/api/library/${encodeURIComponent(id)}/files/${format}`;
}

class LibraryController {
    /**
     * History: every non-expired item, most recent first.
     */
    list(_: Request, res: Response) {
        res.json(library.list());
    }

    /**
     * Stores the file for the requested format (downloads it only the first time) and returns
     * the item plus the URL to get the file. The download is not cancelled if the client leaves:
     * the file stays in the library.
     */
    async download(req: DownloadRequest, res: Response) {
        const id = parseId(req.params.id);
        const format = parseFormat(req.body?.format ?? 'video_audio');
        const item = await ensureFile(id, format);

        res.json({ item, url: fileUrl(id, format) });
    }

    /**
     * Sends a stored file as an attachment.
     */
    async file(req: FileRequest, res: Response) {
        const id = parseId(req.params.id);
        const format = parseFormat(req.params.format);
        const path = library.filePath(id, format);
        const file = library.get(id)?.files[format];

        if (!path || !file) {
            throw new LibraryItemNotFoundError('El archivo no está guardado o ya expiró.');
        }

        await library.touch(id);

        await new Promise<void>((resolve, reject) => {
            res.download(path, file.filename, (err?: Error) => {
                // Client closed the connection mid-transfer: nothing else to do.
                if (err && !res.destroyed) {
                    reject(err);

                    return;
                }

                resolve();
            });
        });
    }

    async thumbnail(req: ItemRequest, res: Response) {
        const id = parseId(req.params.id);
        const path = await ensureThumbnail(id);

        if (!path) {
            throw new LibraryItemNotFoundError('El video no tiene miniatura.');
        }

        await new Promise<void>((resolve, reject) => {
            res.sendFile(path, { maxAge: '1d', headers: { 'Content-Type': 'image/jpeg' } }, (err?: Error) => {
                if (err && !res.destroyed) {
                    reject(err);

                    return;
                }

                resolve();
            });
        });
    }

    async remove(req: ItemRequest, res: Response) {
        const id = parseId(req.params.id);

        if (!(await library.remove(id))) {
            throw new LibraryItemNotFoundError();
        }

        res.status(204).end();
    }
}

export default new LibraryController();
