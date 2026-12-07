# Phase 1 — Media library with 30-day retention

## Context

Personal tool that runs at home (never deployed publicly). It downloads videos from social networks when
the network blocks downloads. Today every search runs yt-dlp and every download is a temporary file that
is deleted after being sent.

## Goals

- Every searched/downloaded video is kept on the server (Docker bind mount, visible on the host) for
  30 days, with its thumbnail.
- A URL that was already searched is not queried again; a file that was already downloaded is served from
  disk without running yt-dlp.
- The history is shared by every device at home (server is the source of truth). The browser keeps a
  30-day cache in localStorage so known searches render instantly.
- Download again from the history.
- Keep the UI simple: one URL input, result card, history list. Tailwind (Play CDN) and lucide stay.

## Non-goals (phase 2)

Image downloads (gallery-dl), mixed collections (carousels with images and videos), playlist-specific UI.
The data model keeps a `kind` field so these can be added later.

## Storage

`LIBRARY_DIR` (Docker: `/data/library`, bind mount `./storage/library`; local: `./storage/library`).

```
<LIBRARY_DIR>/
  queries.json                      # URL -> item ids cache
  .tmp/<random>/                    # in-progress downloads (cleaned on start)
  <itemId>/
    item.json                       # metadata (see model)
    thumbnail.jpg                   # cached thumbnail (remote or generated with ffmpeg)
    <title> [<mediaId>].mp4         # video_audio file
    <title> [<mediaId>].mp3         # audio file
```

- `itemId` = `<extractor_key>-<id>` sanitised to `[A-Za-z0-9_-]` (e.g. `Instagram-Dgc4jBVipVf`). If yt-dlp
  gives no id, a SHA-256 prefix of the URL is used.
- JSON files are written atomically (write to temp file + rename).
- On start the server scans the folders and builds an in-memory index (single process, no DB).

## Model

```ts
interface LibraryItem {
    id: string;
    kind: 'video'; // phase 2: 'image' | 'collection'
    sourceUrl: string; // canonical URL (webpage_url)
    title, description, uploader, uploaderUrl, extractor: string | null;
    duration: number | null;
    liveStatus: string | null;
    remoteThumbnail: string | null;
    hasThumbnail: boolean;
    files: Partial<Record<'video_audio' | 'audio', { filename: string; size: number; createdAt: string }>>;
    createdAt: string;
    updatedAt: string; // last search or download
    expiresAt: string; // updatedAt + LIBRARY_RETENTION_DAYS
}
```

Retention counts from the **last use** (search or download), so something used on day 29 is not deleted
the next day. Cleanup runs on start and every hour: expired items (folder included), expired query cache
entries and leftover `.tmp` folders.

## API

| Method | Path                                 | Description                                                    |
| ------ | ------------------------------------ | -------------------------------------------------------------- |
| GET    | `/api/video/info?url=`               | Cached items for the URL, or run yt-dlp, store and return them |
| GET    | `/api/library`                       | History: non-expired items, most recent first                  |
| POST   | `/api/library/:id/download`          | Ensure the file exists (`{ format }`), returns the item        |
| GET    | `/api/library/:id/files/:format`     | Serve the stored file as an attachment                         |
| GET    | `/api/library/:id/thumbnail`         | Serve the thumbnail (fetch + cache it on first request)        |
| DELETE | `/api/library/:id`                   | Remove an item and its files                                   |

Removed: `POST /api/video/download` and `GET /api/proxy` (replaced by the library endpoints).

### Download flow

1. Client calls `POST /api/library/:id/download`. If the file exists the response is immediate.
2. Otherwise yt-dlp downloads into `.tmp/<random>`; the file is moved into the item folder and `item.json`
   is updated. Concurrent requests for the same item+format share the same promise.
3. The download is **not** cancelled if the client disconnects: the file ends up in the history.
4. Client starts a native browser download with a link to `/api/library/:id/files/:format` (no blob in
   memory, works on phones).

### Thumbnail flow

`GET /api/library/:id/thumbnail`: serve `thumbnail.jpg` if present; else fetch `remoteThumbnail` (image
content-type only, 15 s timeout) and save it; else, if a video file exists, generate a frame with ffmpeg;
else 404 (the UI shows a placeholder icon).

## Frontend

- Search: localStorage cache (`vd:queries`, 30 days) renders known URLs without calling the API.
- Result card: thumbnail, title, uploader/site, duration, buttons "Video" and "Audio". A button whose file
  is already stored shows a "saved" state and downloads immediately.
- History below the search: same card in compact form, newest first, with days left and a delete button.
  It renders from localStorage (`vd:history`) first and is then refreshed from `GET /api/library`.

## Configuration

`LIBRARY_DIR`, `LIBRARY_RETENTION_DAYS` (default 30).

## Testing

`node:test` through `tsx --test` for the library store (ids, persistence, retention cleanup, query cache)
using temporary directories. End-to-end check against Docker with curl and the browser.
