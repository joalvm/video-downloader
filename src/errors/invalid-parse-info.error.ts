import httpError from 'http-errors';

class InvalidParseInfoError extends httpError.BadGateway {
    constructor() {
        super('No se pudo interpretar la información del video.');

        this.name = 'InvalidParseInfoError';

        this.expose = true;
    }
}

export default InvalidParseInfoError;
