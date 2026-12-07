import { stat } from 'node:fs/promises';

import EmptyDownloadError from '@/errors/empty-download.error';
import VideoFormat from '@/shared/types/video-format.type';
import envInt from '@/shared/utils/env-int.util';
import runYtDlp from '@/shared/utils/yt-dlp.util';

/**
 * Descarga un video desde la URL proporcionada usando yt-dlp.
 *
 * @param url - La URL del video a descargar.
 * @param outputDir - Directorio (temporal) donde se guardará el archivo.
 * @param format - Formato de descarga (video, audio o video_audio).
 * @param signal - Permite cancelar la descarga (p. ej. si el cliente se desconecta).
 * @returns La ruta del archivo descargado.
 */
export default async function videoDownload(
    url: string,
    outputDir: string,
    format: VideoFormat = 'video_audio',
    signal?: AbortSignal,
): Promise<string> {
    const stdout = await runYtDlp(makeArgs(url, outputDir, format), {
        timeout: envInt('YTDLP_DOWNLOAD_TIMEOUT', 1800) * 1000,
        signal,
    });

    // `--print after_move:filepath` prints the final path (after merge/conversion).
    const filepath = stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .at(-1);

    if (!filepath) {
        throw new EmptyDownloadError();
    }

    try {
        await stat(filepath);
    } catch {
        throw new EmptyDownloadError();
    }

    return filepath;
}

function makeArgs(url: string, outputDir: string, format: VideoFormat): string[] {
    const maxHeight = envInt('YTDLP_MAX_HEIGHT', 1080);

    const args = [
        // Only ever download a single video, even if the URL belongs to a playlist.
        '--no-playlist',
        '--playlist-items',
        '1',
        // Live streams would never finish downloading. `!=?` also accepts videos whose extractor
        // does not report live_status (Instagram, TikTok, X...); without `?` they are skipped silently.
        '--match-filters',
        '!is_live & live_status!=?is_upcoming',
        '-P',
        outputDir,
        '-o',
        // Video-only files get a suffix so they never collide with the video+audio MP4.
        format === 'video' ? '%(title).150B [%(id)s] (sin audio).%(ext)s' : '%(title).150B [%(id)s].%(ext)s',
        // Safe names for Windows/macOS users while keeping accents and spaces.
        '--windows-filenames',
        // Faster downloads of DASH/HLS formats.
        '--concurrent-fragments',
        '4',
        '--embed-metadata',
        '--no-mtime',
        '--print',
        'after_move:filepath',
    ];

    const maxFilesize = process.env.YTDLP_MAX_FILESIZE;

    if (maxFilesize) {
        args.push('--max-filesize', maxFilesize);
    }

    switch (format) {
        case 'audio':
            args.push(
                '-f',
                'ba/b',
                '--extract-audio',
                '--audio-format',
                'mp3',
                '--audio-quality',
                '0', // Mejor calidad VBR
                '--embed-thumbnail', // Carátula en el mp3
            );
            break;

        case 'video':
            args.push(
                '-f',
                'bv/b',
                // Best resolution up to the limit, preferring H.264 (plays everywhere).
                '-S',
                `res:${maxHeight},vcodec:h264`,
                '--remux-video',
                'mp4',
            );
            break;

        case 'video_audio':
            args.push(
                '-f',
                'bv*+ba/b',
                // Best resolution up to the limit, preferring H.264 + AAC so the MP4 plays
                // on any device (falls back to VP9/AV1/Opus when not available).
                '-S',
                `res:${maxHeight},vcodec:h264,acodec:aac`,
                '--merge-output-format',
                'mp4',
            );
            break;
    }

    args.push('--', url);

    return args;
}
