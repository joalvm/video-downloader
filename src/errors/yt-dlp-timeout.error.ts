import httpError from 'http-errors';

class YtDlpTimeoutError extends httpError.GatewayTimeout {
    constructor() {
        super('La operación tardó demasiado y fue cancelada.');

        this.name = 'YtDlpTimeoutError';

        this.expose = true;
    }
}

export default YtDlpTimeoutError;
