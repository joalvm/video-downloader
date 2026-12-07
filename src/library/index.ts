import { join } from 'node:path';

import { LibraryStore } from '@/library/library.store';
import envInt from '@/shared/utils/env-int.util';

/**
 * Library shared by the whole app. Call `library.init()` before serving requests.
 */
export const library = new LibraryStore(
    process.env.LIBRARY_DIR || join(process.cwd(), 'storage', 'library'),
    envInt('LIBRARY_RETENTION_DAYS', 30),
);
