import httpError from 'http-errors';

class InvalidFormatError extends httpError.NotAcceptable {
    constructor() {
        super('Invalid format requested');

        this.name = 'InvalidFormatError';
    }
}

export default InvalidFormatError;
