# Media Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep every searched/downloaded video on the server for 30 days (with thumbnail), serve repeated
searches and downloads from the library, and show a shared history in the UI.

**Architecture:** A `LibraryStore` (one folder + `item.json` per video, in-memory index, `queries.json`
URL cache) owns persistence and retention. A `library.service` module combines the store with yt-dlp
(info, download) and thumbnails (remote fetch or ffmpeg). Express exposes `/api/library/*`; the frontend
renders from a localStorage cache and revalidates against the server.

**Tech Stack:** Node 26, Express 5, TypeScript 7, yt-dlp, ffmpeg, node:test via `tsx --test`, Tailwind
Play CDN + lucide (kept).

**Spec:** `docs/superpowers/specs/2026-12-07-media-library-design.md`

## Global Constraints

- Retention: `LIBRARY_RETENTION_DAYS` (default 30), counted from the last search or download.
- Storage root: `LIBRARY_DIR` (Docker `/data/library`, bind mount `./storage/library`).
- Item id: `<extractor_key>-<id>` sanitised to `[A-Za-z0-9_-]`, SHA-256 prefix of the URL as fallback.
- JSON writes are atomic (temp file + rename).
- Tailwind Play CDN and lucide stay. UI copy in Spanish.
- No commits unless the user asks.

---

### Task 1: LibraryStore (TDD)

**Files:**
- Create: `src/library/library.types.ts`, `src/library/library.store.ts`
- Test: `src/library/library.store.test.ts`
- Modify: `package.json` (`"test": "tsx --test \"src/**/*.test.ts\""`)

**Interfaces (produces):**

```ts
type LibraryFormat = VideoFormat; // 'video' | 'audio' | 'video_audio'
interface StoredFile { filename: string; size: number; createdAt: string }
interface ItemMetadata {
    extractorKey: string | null; mediaId: string | null; sourceUrl: string;
    title: string | null; description: string | null; uploader: string | null; uploaderUrl: string | null;
    extractor: string | null; duration: number | null; liveStatus: string | null; remoteThumbnail: string | null;
}
interface LibraryItem extends Omit<ItemMetadata, 'extractorKey' | 'mediaId'> {
    id: string; kind: 'video'; hasThumbnail: boolean; files: Partial<Record<LibraryFormat, StoredFile>>;
    createdAt: string; updatedAt: string; expiresAt: string;
}
class LibraryStore {
    constructor(root: string, retentionDays: number, now?: () => Date);
    static makeId(extractorKey: string | null, mediaId: string | null, url: string): string;
    init(): Promise<void>;
    get(id: string): LibraryItem | undefined;          // undefined when expired
    list(): LibraryItem[];                             // newest first
    upsert(meta: ItemMetadata): Promise<LibraryItem>; // keeps files/createdAt, refreshes updatedAt
    touch(id: string): Promise<LibraryItem | undefined>;
    addFile(id: string, format: LibraryFormat, sourcePath: string): Promise<LibraryItem>; // moves file
    filePath(id: string, format: LibraryFormat): string | undefined;
    thumbnailPath(id: string): string;
    setThumbnail(id: string, data: Buffer): Promise<LibraryItem>;
    markThumbnail(id: string): Promise<LibraryItem>;  // thumbnail.jpg written by ffmpeg
    remove(id: string): Promise<boolean>;
    getQuery(url: string): LibraryItem[] | undefined;
    setQuery(url: string, ids: string[]): Promise<void>;
    createTempDir(): Promise<string>;
    cleanup(): Promise<number>;                        // removed items count
}
```

- [ ] Step 1: Write tests (ids, upsert/persist/reload, addFile moves file, thumbnail, remove, query cache,
      retention expiry with injected clock, cleanup removes folders and leftover `.tmp`).
- [ ] Step 2: `npm test` → FAIL (module not found).
- [ ] Step 3: Implement `library.types.ts` and `library.store.ts`.
- [ ] Step 4: `npm test` → PASS; `tsc --noEmit` and `npm run lint` clean.

### Task 2: Library service + API

**Files:**
- Create: `src/library/index.ts` (singleton from env), `src/library/library.service.ts`,
  `src/shared/utils/fetch-image.util.ts`, `src/shared/utils/generate-thumbnail.util.ts`,
  `src/http/controllers/library.controller.ts`, `src/errors/library-item-not-found.error.ts`
- Modify: `src/http/controllers/video.controller.ts` (info only), `src/routes/api.route.ts`,
  `src/server.ts` (await `library.init()`, hourly cleanup)
- Delete: `src/http/controllers/proxy.controller.ts`, `src/errors/proxy-*.error.ts`

**Interfaces (produces):**

```ts
lookup(url: string): Promise<LibraryItem[]>                         // cache or yt-dlp + upsert
ensureFile(id: string, format: LibraryFormat): Promise<LibraryItem> // dedupes concurrent calls
ensureThumbnail(id: string): Promise<string | null>                 // path or null
fetchImage(url: string): Promise<Buffer | null>
generateThumbnail(videoPath: string, outPath: string): Promise<boolean>
```

Routes: `GET /api/video/info`, `GET /api/library`, `POST /api/library/:id/download`,
`GET /api/library/:id/files/:format`, `GET /api/library/:id/thumbnail`, `DELETE /api/library/:id`.

- [ ] Step 1: Implement utilities, service, controller, routes.
- [ ] Step 2: Typecheck + lint + unit tests.

### Task 3: Docker + nginx + config

**Files:** `compose.yml` (bind mount `./storage/library:/data/library`, `LIBRARY_DIR`), `.docker/Dockerfile`
(create `/data/library` owned by `node`), `.docker/nginx.conf` (long timeout for
`/api/library/<id>/download`, no buffering for `/api/library/<id>/files/`), `.gitignore`, `.dockerignore`,
`.env.example`, `README.md`.

- [ ] Step 1: Apply config changes.
- [ ] Step 2: `docker compose up -d --build --wait`; curl: info twice (second must be cached, < 100 ms),
      download twice (second immediate), file GET, thumbnail GET, list, delete. Check files on the host.

### Task 4: Frontend

**Files:** `views/index.ejs`, `public/static/js/index.js`, `public/static/js/library-cache.js` (localStorage).

- [ ] Step 1: Result card + history list + saved state + delete; native download via link.
- [ ] Step 2: localStorage cache (`vd:queries`, `vd:items`, 30 days) with server revalidation.
- [ ] Step 3: Browser check with playwright-cli (search, download, history, re-download, delete, console).
