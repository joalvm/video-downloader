import EmptyInfoResponseError from '@/errors/empty-info-response.error';
import InvalidParseInfoError from '@/errors/invalid-parse-info.error';
import YtDlpError from '@/errors/yt-dlp.error';
import VideoInfo from '@/shared/types/video-info.type';
import envInt from '@/shared/utils/env-int.util';
import runYtDlp from '@/shared/utils/yt-dlp.util';

/**
 * Fields printed by yt-dlp for every video/entry. yt-dlp's object traversal
 * (`%(.{a,b})j`) serialises them as valid JSON and omits the missing ones.
 */
const INFO_FIELDS = [
    'id',
    'title',
    'description',
    'thumbnail',
    'thumbnails',
    'webpage_url',
    'original_url',
    'url',
    'duration',
    'extractor',
    'extractor_key',
    'ie_key',
    'uploader',
    'uploader_url',
    'channel',
    'channel_url',
    'live_status',
];

type RawInfo = Partial<Record<(typeof INFO_FIELDS)[number], unknown>>;

/**
 * Obtiene información sobre un video (o cada video de una playlist) desde la URL proporcionada.
 *
 * @throws {EmptyInfoResponseError} Si yt-dlp no devuelve ningún resultado.
 * @throws {InvalidParseInfoError} Si la salida de yt-dlp no se puede interpretar.
 * @throws {YtDlpError} Si yt-dlp no soporta la URL o el video no está disponible.
 */
export default async function videoInfo(url: string): Promise<VideoInfo[]> {
    let stdout: string;

    try {
        stdout = await runYtDlp(makeArgs(url), { timeout: envInt('YTDLP_INFO_TIMEOUT', 120) * 1000 });
    } catch (error) {
        // With --ignore-errors yt-dlp exits with an error if *some* playlist entries failed:
        // keep the entries that were printed.
        if (error instanceof YtDlpError && error.stdout.trim()) {
            stdout = error.stdout;
        } else {
            throw error;
        }
    }

    const lines = stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

    if (!lines.length) {
        throw new EmptyInfoResponseError();
    }

    try {
        return lines.map((line) => normalize(JSON.parse(line) as RawInfo));
    } catch {
        throw new InvalidParseInfoError();
    }
}

function makeArgs(url: string): string[] {
    return [
        // Skip unavailable/private entries of a playlist instead of failing.
        '--ignore-errors',
        '--yes-playlist',
        // List playlist entries without resolving each video (much faster for big playlists).
        '--flat-playlist',
        '--playlist-items',
        `1:${envInt('YTDLP_PLAYLIST_LIMIT', 50)}`,
        '--print',
        `%(.{${INFO_FIELDS.join(',')}})j`,
        '--',
        url,
    ];
}

function str(value: unknown): string | null {
    return typeof value === 'string' && value ? value : null;
}

function num(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Picks the best thumbnail: the `thumbnail` field, or the last (largest) entry of `thumbnails`.
 */
function pickThumbnail(raw: RawInfo): string | null {
    const thumbnail = str(raw.thumbnail);

    if (thumbnail) {
        return thumbnail;
    }

    if (Array.isArray(raw.thumbnails)) {
        for (let i = raw.thumbnails.length - 1; i >= 0; i--) {
            const item = raw.thumbnails[i] as { url?: unknown } | null;
            const candidate = str(item?.url);

            if (candidate) {
                return candidate;
            }
        }
    }

    return null;
}

function normalize(raw: RawInfo): VideoInfo {
    const url = str(raw.url);

    return {
        id: str(raw.id),
        title: str(raw.title),
        description: str(raw.description),
        thumbnail: pickThumbnail(raw),
        // In flat playlists `url` is the URL of the entry and `webpage_url` may be missing.
        webpage_url: str(raw.webpage_url) ?? (url?.startsWith('http') ? url : null),
        original_url: str(raw.original_url),
        url,
        duration: num(raw.duration),
        extractor: str(raw.extractor),
        // Flat playlist entries only carry ie_key.
        extractor_key: str(raw.extractor_key) ?? str(raw.ie_key),
        uploader: str(raw.uploader) ?? str(raw.channel),
        uploader_url: str(raw.uploader_url) ?? str(raw.channel_url),
        live_status: str(raw.live_status),
    };
}
