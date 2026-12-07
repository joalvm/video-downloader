import httpError from 'http-errors';

class EmptyInfoResponseError extends httpError.UnprocessableEntity {
    constructor() {
        super('No se encontró información del video en la URL indicada.');

        this.name = 'EmptyInfoResponseError';
    }
}

export default EmptyInfoResponseError;
