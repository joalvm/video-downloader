import httpError from 'http-errors';

class ProxyHttpError extends httpError.BadGateway {
    constructor(status: number) {
        super(`HTTP error! status: ${status}`);

        this.name = 'ProxyHttpError';
    }
}

export default ProxyHttpError;
