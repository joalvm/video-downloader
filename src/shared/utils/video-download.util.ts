import { execFile } from 'node:child_process';
import VideoFormat from '../types/video-format.type';

const formats: Record<VideoFormat, string> = {
    video: 'bestvideo/best',
    audio: 'bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio/best',
    video_audio: 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/bestvideo+bestaudio/best',
};

/**
 * Descarga un video desde la URL proporcionada usando yt-dlp.
 *
 * @param {string} url - La URL del video a descargar.
 * @param {string} outputDir - El directorio donde se guardará el video descargado.
 * @param {VideoFormat} format - El formato de descarga (video, audio o video_audio).
 * @returns {Promise<string>} Una promesa que se resuelve con la ruta del archivo descargado.
 *
 * @throws {Error} Si el proceso de descarga falla.
 */
export default async function videoDownload(
    url: string,
    outputDir: string,
    format: VideoFormat = 'video_audio',
): Promise<string> {
    return new Promise((resolve, reject) => {
        execFile('yt-dlp', makeCommand(url, outputDir, format), { encoding: 'utf-8' }, (error, stdout) => {
            if (error) {
                reject(new Error(error.message));

                return;
            }

            resolve(stdout.toString().trim());
        });
    });
}

function makeCommand(url: string, outputDir: string, format: VideoFormat): string[] {
    const command = [
        '--no-check-certificates',
        '--age-limit',
        '99',
        '-f',
        formats[format],
        '-P',
        outputDir,
        '--restrict-filenames',
        '-o',
        '%(title|lower).40s__%(uploader|lower).15s__%(id)s.%(ext)s',
        '--add-metadata',
        '--print',
        'after_move:filepath',
        '--impersonate',
        'Chrome',
    ];

    // Opciones específicas para audio
    if (format === 'audio') {
        command.push(
            '--extract-audio',
            '--audio-format',
            'mp3',
            '--audio-quality',
            '0', // Máxima calidad
        );
    }

    if (['video', 'video_audio'].includes(format)) {
        command.push('--merge-output-format', 'mp4');
    }

    command.push(url); // La URL siempre al final

    return command;
}
