import { execFile } from 'node:child_process';

import EmptyInfoResponseError from '@/errors/empty-info-response.error';
import InvalidParseInfoError from '@/errors/invalid-parse-info.error';
import VideoInfo from '../types/video-info.type';

/**
 * Obtiene información sobre un video desde la URL proporcionada.
 *
 * @param {string} url - La URL del video del cual se desea obtener información.
 * @returns {Promise<VideoInfo[]>} Una promesa que se resuelve con un array de objetos VideoInfo.
 *
 * @throws {Error} Si el proceso de obtención de información falla o si la respuesta no se puede parsear correctamente.
 */
export default async function videoInfo(url: string): Promise<VideoInfo[]> {
    return new Promise((resolve, reject) => {
        const command = makeCommand(url);

        execFile('yt-dlp', command, (error, stdout) => {
            if (error) {
                reject(new Error(error.message));

                return;
            }

            try {
                const outputs = stdout
                    .trim()
                    .split('\n')
                    .map((e) => JSON.parse(e) as VideoInfo);

                if (!outputs.length) {
                    reject(new EmptyInfoResponseError());

                    return;
                }

                resolve(outputs);
            } catch {
                reject(new InvalidParseInfoError());
            }
        });
    });
}

function makeCommand(url: string): string[] {
    const printOtions = [
        '"id":%(id|null)j',
        '"title":%(title|null)j',
        '"description":%(description|null)j',
        '"thumbnail":%(thumbnail|url|null)j',
        '"original_url":%(original_url|null)j',
        '"url":%(url|null)j',
        '"duration":%(duration|null)j',
        '"extractor":%(extractor|null)j',
        '"extractor_key":%(extractor_key|null)j',
        '"uploader":%(uploader|null)j',
        '"uploader_url":%(uploader_url|null)j',
    ].join(',');

    const command = [
        '--no-check-certificates',
        '--age-limit',
        '99',
        '--ignore-errors',
        '--print',
        `{${printOtions}}`,
        '--yes-playlist',
        '--skip-download',
        '--no-playlist-reverse',
        '--impersonate',
        'Chrome',
    ];

    command.push(url);

    return command;
}
