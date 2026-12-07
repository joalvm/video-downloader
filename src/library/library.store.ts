import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { ItemMetadata, LibraryFormat, LibraryItem, QueryEntry } from '@/library/library.types';

const DAY_MS = 24 * 60 * 60 * 1000;
const ITEM_FILE = 'item.json';
const QUERIES_FILE = 'queries.json';
const THUMBNAIL_FILE = 'thumbnail.jpg';
const TEMP_DIR = '.tmp';
/** Temp download folders older than this are considered abandoned. */
const TEMP_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/**
 * Persistent media library.
 *
 * Layout: `<root>/<itemId>/item.json` + media files + `thumbnail.jpg`, `<root>/queries.json`
 * (URL -> item ids) and `<root>/.tmp` for downloads in progress. Everything is indexed in memory
 * on `init()`; JSON files are written atomically.
 *
 * Items expire `retentionDays` after their last use (search or download).
 */
export class LibraryStore {
    private readonly items = new Map<string, LibraryItem>();
    private queries: Record<string, QueryEntry> = {};
    private queriesWrite: Promise<void> = Promise.resolve();

    constructor(
        private readonly root: string,
        private readonly retentionDays: number,
        private readonly now: () => Date = () => new Date(),
    ) {}

    static makeId(extractorKey: string | null, mediaId: string | null, url: string): string {
        if (extractorKey && mediaId) {
            return `${extractorKey}-${mediaId}`.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);
        }

        return `url-${createHash('sha256').update(url).digest('hex').slice(0, 16)}`;
    }

    async init(): Promise<void> {
        await mkdir(this.root, { recursive: true });
        // No download can be running yet: drop leftovers of a previous run.
        await rm(join(this.root, TEMP_DIR), { recursive: true, force: true });
        await mkdir(join(this.root, TEMP_DIR), { recursive: true });

        this.items.clear();

        for (const entry of await readdir(this.root, { withFileTypes: true })) {
            if (!entry.isDirectory() || entry.name.startsWith('.')) {
                continue;
            }

            const item = await this.readItem(entry.name);

            if (item) {
                this.items.set(item.id, { ...item, expiresAt: this.expiresAt(item.updatedAt) });
            }
        }

        try {
            this.queries = JSON.parse(await readFile(join(this.root, QUERIES_FILE), 'utf8')) as Record<
                string,
                QueryEntry
            >;
        } catch {
            this.queries = {};
        }
    }

    get(id: string): LibraryItem | undefined {
        const item = this.items.get(id);

        return item && !this.isExpired(item.updatedAt) ? item : undefined;
    }

    list(): LibraryItem[] {
        return [...this.items.values()]
            .filter((item) => !this.isExpired(item.updatedAt))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    async upsert(meta: ItemMetadata): Promise<LibraryItem> {
        const id = LibraryStore.makeId(meta.extractorKey, meta.mediaId, meta.sourceUrl);
        const existing = this.items.get(id);
        const now = this.now().toISOString();

        const item: LibraryItem = {
            id,
            kind: 'video',
            sourceUrl: meta.sourceUrl,
            title: meta.title ?? existing?.title ?? null,
            description: meta.description ?? existing?.description ?? null,
            uploader: meta.uploader ?? existing?.uploader ?? null,
            uploaderUrl: meta.uploaderUrl ?? existing?.uploaderUrl ?? null,
            extractor: meta.extractor ?? existing?.extractor ?? null,
            duration: meta.duration ?? existing?.duration ?? null,
            liveStatus: meta.liveStatus ?? existing?.liveStatus ?? null,
            remoteThumbnail: meta.remoteThumbnail ?? existing?.remoteThumbnail ?? null,
            hasThumbnail: existing?.hasThumbnail ?? false,
            files: existing?.files ?? {},
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
            expiresAt: this.expiresAt(now),
        };

        return this.save(item);
    }

    async touch(id: string): Promise<LibraryItem | undefined> {
        const item = this.get(id);

        if (!item) {
            return undefined;
        }

        const now = this.now().toISOString();

        return this.save({ ...item, updatedAt: now, expiresAt: this.expiresAt(now) });
    }

    /**
     * Moves `sourcePath` into the item folder and registers it as the file for `format`.
     */
    async addFile(id: string, format: LibraryFormat, sourcePath: string): Promise<LibraryItem> {
        const item = this.require(id);
        const filename = basename(sourcePath);
        const destination = join(this.itemDir(id), filename);
        const previous = item.files[format];

        await mkdir(this.itemDir(id), { recursive: true });

        if (previous && previous.filename !== filename) {
            await rm(join(this.itemDir(id), previous.filename), { force: true });
        }

        await moveFile(sourcePath, destination);

        const { size } = await stat(destination);
        const now = this.now().toISOString();

        return this.save({
            ...item,
            files: { ...item.files, [format]: { filename, size, createdAt: now } },
            updatedAt: now,
            expiresAt: this.expiresAt(now),
        });
    }

    /**
     * Absolute path of the stored file, or undefined if it does not exist (expired, never
     * downloaded or deleted by hand).
     */
    filePath(id: string, format: LibraryFormat): string | undefined {
        const file = this.get(id)?.files[format];

        if (!file) {
            return undefined;
        }

        const path = join(this.itemDir(id), file.filename);

        return existsSync(path) ? path : undefined;
    }

    thumbnailPath(id: string): string {
        return join(this.itemDir(id), THUMBNAIL_FILE);
    }

    async setThumbnail(id: string, data: Buffer): Promise<LibraryItem> {
        const item = this.require(id);

        await mkdir(this.itemDir(id), { recursive: true });
        await writeAtomic(this.thumbnailPath(id), data);

        return this.save({ ...item, hasThumbnail: true });
    }

    async remove(id: string): Promise<boolean> {
        if (!this.items.delete(id)) {
            return false;
        }

        await rm(this.itemDir(id), { recursive: true, force: true });

        return true;
    }

    /**
     * Items returned by a previous search of `url`, or undefined when the search must run again.
     */
    getQuery(url: string): LibraryItem[] | undefined {
        const entry = this.queries[url];

        if (!entry || this.isExpired(entry.updatedAt)) {
            return undefined;
        }

        const items = entry.itemIds.map((id) => this.get(id));

        return items.every((item) => item !== undefined) ? items : undefined;
    }

    async setQuery(url: string, ids: string[]): Promise<void> {
        this.queries[url] = { itemIds: ids, updatedAt: this.now().toISOString() };

        await this.saveQueries();
    }

    async createTempDir(): Promise<string> {
        return mkdtemp(join(this.root, TEMP_DIR, 'dl-'));
    }

    /**
     * Deletes expired items (with their files), stale query cache entries and abandoned temp
     * folders. Returns the number of removed items.
     */
    async cleanup(): Promise<number> {
        let removed = 0;

        for (const item of [...this.items.values()]) {
            if (this.isExpired(item.updatedAt)) {
                await this.remove(item.id);
                removed++;
            }
        }

        for (const [url, entry] of Object.entries(this.queries)) {
            if (this.isExpired(entry.updatedAt) || entry.itemIds.some((id) => !this.items.has(id))) {
                delete this.queries[url];
            }
        }

        await this.saveQueries();

        const tempRoot = join(this.root, TEMP_DIR);

        for (const entry of await readdir(tempRoot, { withFileTypes: true }).catch(() => [])) {
            const path = join(tempRoot, entry.name);
            const { mtimeMs } = await stat(path);

            if (this.now().getTime() - mtimeMs > TEMP_MAX_AGE_MS) {
                await rm(path, { recursive: true, force: true });
            }
        }

        return removed;
    }

    private itemDir(id: string): string {
        return join(this.root, id);
    }

    private require(id: string): LibraryItem {
        const item = this.items.get(id);

        if (!item) {
            throw new Error(`Library item not found: ${id}`);
        }

        return item;
    }

    private expiresAt(updatedAt: string): string {
        return new Date(new Date(updatedAt).getTime() + this.retentionDays * DAY_MS).toISOString();
    }

    private isExpired(updatedAt: string): boolean {
        return this.now().getTime() >= new Date(this.expiresAt(updatedAt)).getTime();
    }

    private async save(item: LibraryItem): Promise<LibraryItem> {
        this.items.set(item.id, item);

        await mkdir(this.itemDir(item.id), { recursive: true });
        await writeAtomic(join(this.itemDir(item.id), ITEM_FILE), JSON.stringify(item, null, 2));

        return item;
    }

    private async readItem(dir: string): Promise<LibraryItem | undefined> {
        try {
            const item = JSON.parse(await readFile(join(this.root, dir, ITEM_FILE), 'utf8')) as LibraryItem;

            if (item.id !== dir || typeof item.updatedAt !== 'string' || typeof item.files !== 'object') {
                return undefined;
            }

            return item;
        } catch {
            return undefined;
        }
    }

    private saveQueries(): Promise<void> {
        // Serialise writes so an older snapshot never overwrites a newer one.
        this.queriesWrite = this.queriesWrite
            .catch(() => undefined)
            .then(() => writeAtomic(join(this.root, QUERIES_FILE), JSON.stringify(this.queries, null, 2)));

        return this.queriesWrite;
    }
}

async function writeAtomic(path: string, data: string | Buffer): Promise<void> {
    const temp = `${path}.${randomBytes(6).toString('hex')}.tmp`;

    await writeFile(temp, data);
    await rename(temp, path);
}

async function moveFile(source: string, destination: string): Promise<void> {
    try {
        await rename(source, destination);
    } catch (error) {
        // Different filesystems: copy + delete.
        if ((error as NodeJS.ErrnoException).code !== 'EXDEV') {
            throw error;
        }

        await copyFile(source, destination);
        await rm(source, { force: true });
    }
}
