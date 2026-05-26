import { Readable } from 'node:stream';

import { Request, Response } from 'express';

import InvalidOrMissingUrlError from '@/errors/invalid-or-missing-url.error';
import ProxyEmptyBodyError from '@/errors/proxy-empty-body.error';
import ProxyHttpError from '@/errors/proxy-http.error';
import validateUrl from '@/shared/utils/validate-url.util';

export type ProxyRequest = Request<null, null, null, { url?: string }>;

class ProxyController {
    /**
     * Handler proxy to fetch and stream external resources.
     */
    async index(req: ProxyRequest, res: Response) {
        const { url } = req.query;

        if (!url || !validateUrl(url)) {
            throw new InvalidOrMissingUrlError();
        }

        const response = await fetch(url);

        if (!response.ok) {
            throw new ProxyHttpError(response.status);
        }

        if (!response.body) {
            throw new ProxyEmptyBodyError();
        }

        Readable.fromWeb(response.body).pipe(res);
    }
}

export default new ProxyController();
