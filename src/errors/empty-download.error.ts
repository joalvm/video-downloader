import httpError from 'http-errors';

class EmptyDownloadError extends httpError.UnprocessableEntity {
    constructor() {
        super('No se generó ningún archivo. El video puede ser una transmisión en vivo o no estar disponible.');

        this.name = 'EmptyDownloadError';
    }
}

export default EmptyDownloadError;
