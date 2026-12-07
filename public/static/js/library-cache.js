/**
 * localStorage cache of the server library (30 days).
 *
 * - `vd:items`: library items by id (as returned by the API).
 * - `vd:queries`: URL -> item ids, so known searches render without waiting for the server.
 *
 * The server is the source of truth: `replaceAll()` syncs the cache with GET /api/library.
 */

const libraryCache = (() => {
    const TTL_MS = 30 * 24 * 60 * 60 * 1000;
    const ITEMS_KEY = 'vd:items';
    const QUERIES_KEY = 'vd:queries';

    function read(key) {
        try {
            return JSON.parse(localStorage.getItem(key)) || {};
        } catch {
            return {};
        }
    }

    function write(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch {
            // Storage full or disabled: the app keeps working with the server only.
        }
    }

    function isAlive(item) {
        return item && new Date(item.expiresAt).getTime() > Date.now();
    }

    function prune(items, queries) {
        for (const [id, item] of Object.entries(items)) {
            if (!isAlive(item)) {
                delete items[id];
            }
        }

        for (const [url, query] of Object.entries(queries)) {
            if (Date.now() - query.at > TTL_MS || query.ids.some((id) => !items[id])) {
                delete queries[url];
            }
        }

        write(ITEMS_KEY, items);
        write(QUERIES_KEY, queries);
    }

    return {
        /** Items of a previous search of `url`, or null. */
        getQuery(url) {
            const query = read(QUERIES_KEY)[url];
            const items = read(ITEMS_KEY);

            if (!query || Date.now() - query.at > TTL_MS) {
                return null;
            }

            const result = query.ids.map((id) => items[id]);

            return result.every(isAlive) ? result : null;
        },

        setQuery(url, list) {
            const items = read(ITEMS_KEY);
            const queries = read(QUERIES_KEY);

            for (const item of list) {
                items[item.id] = item;
            }

            queries[url] = { ids: list.map((item) => item.id), at: Date.now() };
            prune(items, queries);
        },

        saveItem(item) {
            const items = read(ITEMS_KEY);

            items[item.id] = item;
            write(ITEMS_KEY, items);
        },

        /** Replaces the cached items with the server library. */
        replaceAll(list) {
            const items = {};

            for (const item of list) {
                items[item.id] = item;
            }

            prune(items, read(QUERIES_KEY));
        },

        remove(id) {
            const items = read(ITEMS_KEY);

            delete items[id];
            prune(items, read(QUERIES_KEY));
        },

        /** Non-expired items, most recent first. */
        list() {
            return Object.values(read(ITEMS_KEY))
                .filter(isAlive)
                .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        },
    };
})();
