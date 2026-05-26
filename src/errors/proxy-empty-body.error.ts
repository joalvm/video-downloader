import httpError from 'http-errors';

class ProxyEmptyBodyError extends httpError.BadGateway {
    constructor() {
        super('Response body is null');

        this.name = 'ProxyEmptyBodyError';
    }
}

export default ProxyEmptyBodyError;
