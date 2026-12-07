import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { LibraryStore } from '@/library/library.store';
import { ItemMetadata } from '@/library/library.types';

const DAY = 24 * 60 * 60 * 1000;

function meta(overrides: Partial<ItemMetadata> = {}): ItemMetadata {
    return {
        extractorKey: 'Instagram',
        mediaId: 'Dgc4jBVipVf',
        sourceUrl: 'https://www.instagram.com/reel/Dgc4jBVipVf/',
        title: 'Funny cat',
        description: null,
        uploader: 'someone',
        uploaderUrl: null,
        extractor: 'Instagram',
        duration: 12,
        liveStatus: null,
        remoteThumbnail: 'https://example.com/thumb.jpg',
        ...overrides,
    };
}

describe('LibraryStore', () => {
    let root: string;
    let now: Date;
    const clock = () => now;

    beforeEach(async () => {
        root = await mkdtemp(join(tmpdir(), 'library-test-'));
        now = new Date('2026-12-01T00:00:00.000Z');
    });

    afterEach(async () => {
        await rm(root, { recursive: true, force: true });
    });

    async function createStore(retentionDays = 30) {
        const store = new LibraryStore(root, retentionDays, clock);
        await store.init();

        return store;
    }

    describe('makeId', () => {
        it('uses extractor key and media id', () => {
            assert.equal(LibraryStore.makeId('Instagram', 'Dgc4jBVipVf', 'https://x'), 'Instagram-Dgc4jBVipVf');
        });

        it('sanitises unsafe characters', () => {
            assert.equal(LibraryStore.makeId('Generic', '../a b/c', 'https://x'), 'Generic-___a_b_c');
        });

        it('falls back to a hash of the URL', () => {
            const id = LibraryStore.makeId(null, null, 'https://example.com/video');

            assert.match(id, /^url-[a-f0-9]{16}$/);
            assert.equal(id, LibraryStore.makeId(null, null, 'https://example.com/video'));
        });
    });

    it('upserts an item and persists it across instances', async () => {
        const store = await createStore();
        const item = await store.upsert(meta());

        assert.equal(item.id, 'Instagram-Dgc4jBVipVf');
        assert.equal(item.kind, 'video');
        assert.equal(item.title, 'Funny cat');
        assert.equal(item.createdAt, now.toISOString());
        assert.equal(item.expiresAt, new Date(now.getTime() + 30 * DAY).toISOString());
        assert.deepEqual(item.files, {});

        const reloaded = await createStore();

        assert.equal(reloaded.get(item.id)?.title, 'Funny cat');
        assert.equal(reloaded.list().length, 1);
    });

    it('keeps createdAt and files when updating metadata', async () => {
        const store = await createStore();
        const created = await store.upsert(meta());
        const source = join(root, 'source.mp4');

        await writeFile(source, 'video-bytes');
        await store.addFile(created.id, 'video_audio', source);

        now = new Date(now.getTime() + DAY);
        const updated = await store.upsert(meta({ title: 'New title' }));

        assert.equal(updated.title, 'New title');
        assert.equal(updated.createdAt, created.createdAt);
        assert.equal(updated.updatedAt, now.toISOString());
        assert.ok(updated.files.video_audio);
    });

    it('moves added files into the item folder', async () => {
        const store = await createStore();
        const item = await store.upsert(meta());
        const source = join(root, 'Funny cat [Dgc4jBVipVf].mp4');

        await writeFile(source, 'video-bytes');
        const updated = await store.addFile(item.id, 'video_audio', source);
        const path = store.filePath(item.id, 'video_audio');

        assert.equal(updated.files.video_audio?.filename, 'Funny cat [Dgc4jBVipVf].mp4');
        assert.equal(updated.files.video_audio?.size, 11);
        assert.ok(path);
        assert.equal(await readFile(path, 'utf8'), 'video-bytes');
        assert.equal(existsSync(source), false);
        assert.equal(store.filePath(item.id, 'audio'), undefined);
    });

    it('stores thumbnails', async () => {
        const store = await createStore();
        const item = await store.upsert(meta());

        assert.equal(item.hasThumbnail, false);

        const updated = await store.setThumbnail(item.id, Buffer.from('jpg'));

        assert.equal(updated.hasThumbnail, true);
        assert.equal(await readFile(store.thumbnailPath(item.id), 'utf8'), 'jpg');
    });

    it('removes items and their folder', async () => {
        const store = await createStore();
        const item = await store.upsert(meta());

        assert.equal(await store.remove(item.id), true);
        assert.equal(store.get(item.id), undefined);
        assert.equal(existsSync(join(root, item.id)), false);
        assert.equal(await store.remove(item.id), false);
    });

    it('caches queries and refreshes the items they return', async () => {
        const store = await createStore();
        const item = await store.upsert(meta());
        const url = 'https://www.instagram.com/reel/Dgc4jBVipVf/?igsh=abc';

        assert.equal(store.getQuery(url), undefined);

        await store.setQuery(url, [item.id]);
        now = new Date(now.getTime() + 10 * DAY);

        const reloaded = await createStore();
        const cached = reloaded.getQuery(url);

        assert.deepEqual(
            cached?.map((i) => i.id),
            [item.id],
        );
    });

    it('misses the query cache when an item no longer exists', async () => {
        const store = await createStore();
        const item = await store.upsert(meta());

        await store.setQuery('https://a', [item.id]);
        await store.remove(item.id);

        assert.equal(store.getQuery('https://a'), undefined);
    });

    it('expires items after the retention period counted from the last use', async () => {
        const store = await createStore(30);
        const item = await store.upsert(meta());

        now = new Date(now.getTime() + 29 * DAY);
        await store.touch(item.id);

        now = new Date(now.getTime() + 29 * DAY);
        assert.ok(store.get(item.id), 'touched item is still alive');

        now = new Date(now.getTime() + 2 * DAY);
        assert.equal(store.get(item.id), undefined);
        assert.equal(store.list().length, 0);
    });

    it('cleanup deletes expired items, expired queries and leftover temp folders', async () => {
        const store = await createStore(30);
        const expired = await store.upsert(meta());

        await store.setQuery('https://old', [expired.id]);
        const temp = await store.createTempDir();

        now = new Date(now.getTime() + 20 * DAY);
        const alive = await store.upsert(meta({ mediaId: 'alive', sourceUrl: 'https://alive' }));

        now = new Date(now.getTime() + 11 * DAY);
        const removed = await store.cleanup();

        assert.equal(removed, 1);
        assert.equal(existsSync(join(root, expired.id)), false);
        assert.ok(existsSync(join(root, alive.id)));
        assert.equal(existsSync(temp), false);

        const queries = JSON.parse(await readFile(join(root, 'queries.json'), 'utf8')) as Record<string, unknown>;

        assert.equal(queries['https://old'], undefined);
    });

    it('ignores folders without a valid item.json', async () => {
        await mkdir(join(root, 'broken'));
        await writeFile(join(root, 'broken', 'item.json'), '{not json');

        const store = await createStore();

        assert.equal(store.list().length, 0);
    });
});
