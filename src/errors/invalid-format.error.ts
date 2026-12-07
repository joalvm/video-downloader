import httpError from 'http-errors';

class InvalidFormatError extends httpError.BadRequest {
    constructor() {
        super('Formato de descarga no válido.');

        this.name = 'InvalidFormatError';
    }
}

export default InvalidFormatError;
