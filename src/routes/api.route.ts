import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import LibraryController, { DownloadRequest, FileRequest, ItemRequest } from '@/http/controllers/library.controller';
import VideoController, { InfoRequest } from '@/http/controllers/video.controller';
import envInt from '@/shared/utils/env-int.util';

const routes = Router();

// yt-dlp calls are expensive: keep them limited per IP. Cached answers are cheap,
// but the limit is generous enough for normal use at home.
const videoLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: envInt('RATE_LIMIT_VIDEO_PER_MINUTE', 30),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Demasiadas solicitudes, intenta de nuevo en un minuto.' },
});

// Información del video (o de cada video de una playlist)
routes.get('/video/info', videoLimiter, (req: InfoRequest, res) => VideoController.info(req, res));

// Historial / biblioteca
routes.get('/library', (req, res) => LibraryController.list(req, res));
routes.post('/library/:id/download', videoLimiter, (req: DownloadRequest, res) => LibraryController.download(req, res));
routes.get('/library/:id/files/:format', (req: FileRequest, res) => LibraryController.file(req, res));
routes.get('/library/:id/thumbnail', (req: ItemRequest, res) => LibraryController.thumbnail(req, res));
routes.delete('/library/:id', (req: ItemRequest, res) => LibraryController.remove(req, res));

export default routes;
