import httpError from 'http-errors';

class InvalidOrMissingUrlError extends httpError.BadRequest {
    constructor() {
        super('La URL no es válida o no fue enviada.');

        this.name = 'InvalidOrMissingUrlError';
    }
}

export default InvalidOrMissingUrlError;
