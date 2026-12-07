import { Request, Response } from 'express';

import InvalidOrMissingUrlError from '@/errors/invalid-or-missing-url.error';
import { lookup } from '@/library/library.service';
import validateUrl from '@/shared/utils/validate-url.util';

export type InfoRequest = Request<Record<string, string>, unknown, unknown, { url?: unknown }>;

class VideoController {
    /**
     * Video info for a URL. Already searched URLs are answered from the library
     * without running yt-dlp again.
     */
    async info(req: InfoRequest, res: Response) {
        const { url } = req.query;

        if (!validateUrl(url)) {
            throw new InvalidOrMissingUrlError();
        }

        res.json(await lookup(url.trim()));
    }
}

export default new VideoController();
