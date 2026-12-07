import httpError from 'http-errors';

class YtDlpNotInstalledError extends httpError.InternalServerError {
    constructor() {
        super('yt-dlp no está instalado en el servidor.');

        this.name = 'YtDlpNotInstalledError';

        this.expose = true;
    }
}

export default YtDlpNotInstalledError;
