import httpError from 'http-errors';

class LibraryItemNotFoundError extends httpError.NotFound {
    constructor(message = 'El video no existe en el historial o ya expiró.') {
        super(message);

        this.name = 'LibraryItemNotFoundError';
    }
}

export default LibraryItemNotFoundError;
