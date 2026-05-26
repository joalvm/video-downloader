import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';

import { Request, Response } from 'express';

import InvalidOrMissingUrlError from '@/errors/invalid-or-missing-url.error';
import VideoFormat from '@/shared/types/video-format.type';
import videoDownload from '@/shared/utils/video-download.util';
import videoInfo from '@/shared/utils/video-info.util';
import InvalidFormatError from '@/errors/invalid-format.error';

export type InfoRequest = Request<null, null, null, { url: string }>;

export type DownloadRequest = Request<null, null, { url: string; format?: VideoFormat }>;

class VideoController {
    /**
     * Handler to get video info from a provided URL.
     */
    async info(req: InfoRequest, res: Response) {
        const { url } = req.query;

        if (!url) {
            throw new InvalidOrMissingUrlError();
        }

        res.json(await videoInfo(url));
    }

    /**
     * Handler to download a video from a provided URL and format.
     */
    async download(req: DownloadRequest, res: Response) {
        const { url } = req.body;
        let { format } = req.body;

        if (!url) {
            throw new InvalidOrMissingUrlError();
        }

        if (!format) {
            format = 'video_audio';
        }

        if (!['video', 'audio', 'video_audio'].includes(format)) {
            throw new InvalidFormatError();
        }

        const filepath = await videoDownload(url, join(tmpdir(), 'downloads'), format);

        res.download(filepath, basename(filepath), (err: Error | null) => {
            if (err) {
                console.error('Error sending file:', err);
            }
        });
    }
}

export default new VideoController();
