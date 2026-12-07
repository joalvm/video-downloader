# Video Downloader

Aplicación web para obtener la información de un video (o playlist) y descargarlo como MP4 (video + audio)
o MP3, usando [yt-dlp](https://github.com/yt-dlp/yt-dlp) y ffmpeg.

Stack: Node.js 26, Express 5, TypeScript 7, yt-dlp, ffmpeg y nginx.

## Docker (recomendado)

### 1. Crear el archivo `.env`

```shell
cp .env.example .env
```

Asigna a `APP_KEY` un valor aleatorio (se usa para firmar cookies). Todas las variables están documentadas
en `.env.example`.

### 2. Construir y levantar

```shell
docker compose up --build -d
```

La aplicación queda disponible en <http://localhost:83> (se cambia con `HTTP_PORT`).

- `app`: Node.js + yt-dlp + ffmpeg, corre con un usuario sin privilegios y tiene healthcheck en `/health`.
- `nginx`: proxy inverso, arranca cuando la app está saludable.

yt-dlp se actualiza cada vez que arranca el contenedor (`YTDLP_AUTO_UPDATE=true`), porque sitios como
YouTube cambian seguido y las versiones viejas dejan de funcionar. Para aplicar la actualización, reinicia
la app:

```shell
docker compose restart app
```

Desde otros dispositivos de la red local (por ejemplo el celular) entra con la IP del equipo:
`http://<ip-del-equipo>:83`. En Windows, el firewall debe permitir el puerto en el perfil de red
privada.

### Logs y estado

```shell
docker compose ps
docker compose logs -f app
```

### Detener

```shell
docker compose down
```

## Desarrollo local

Requisitos: Node.js >= 24, `yt-dlp` (con `curl_cffi` para `--impersonate`) y `ffmpeg` en el `PATH`.

```shell
npm install
npm run dev
```

| Script              | Descripción                                      |
| ------------------- | ------------------------------------------------ |
| `npm run dev`       | Modo watch con tsx                               |
| `npm run build`     | Compila a `build/` (TypeScript 7)                |
| `npm start`         | Ejecuta el build compilado                       |
| `npm run typecheck` | Verifica tipos sin generar archivos              |
| `npm run lint`      | ESLint (typescript-eslint con reglas de tipos)   |
| `npm test`          | Tests (node:test con tsx)                        |

### TypeScript 7 y typescript-eslint

`tsc` es TypeScript 7 (compilador nativo, instalado como `@typescript/native`). typescript-eslint todavía
necesita la API de TypeScript 6, por eso el paquete `typescript` es un alias de `@typescript/typescript6`,
como recomienda el equipo de TypeScript. Quita el alias cuando typescript-eslint soporte TypeScript 7.

## Biblioteca

Cada video consultado o descargado se guarda en el servidor, en `./storage/library` (montado en
`/data/library` dentro del contenedor):

```text
storage/library/
├── queries.json                  # URL consultada -> videos (evita volver a consultar)
└── <extractor>-<id>/
    ├── item.json                 # metadatos
    ├── thumbnail.jpg             # miniatura del sitio o generada con ffmpeg
    └── <título> [<id>].mp4|mp3   # archivos descargados
```

- Consultar una URL ya consultada responde desde la biblioteca, sin llamar a yt-dlp.
- Descargar un formato ya guardado entrega el archivo existente.
- Cada video se conserva `LIBRARY_RETENTION_DAYS` días (30 por defecto) desde su último uso; una limpieza
  cada hora borra los vencidos.
- El navegador guarda una copia del historial en `localStorage` (30 días) para mostrarlo al instante.

| Endpoint                              | Descripción                                    |
| ------------------------------------- | ---------------------------------------------- |
| `GET /api/video/info?url=`            | Información del video o playlist (con caché)   |
| `GET /api/library`                    | Historial                                      |
| `POST /api/library/:id/download`      | Guarda el formato (`{ "format": "audio" }`)    |
| `GET /api/library/:id/files/:format`  | Archivo guardado                               |
| `GET /api/library/:id/thumbnail`      | Miniatura                                      |
| `DELETE /api/library/:id`             | Elimina el video y sus archivos                |

## Opciones de yt-dlp

- **Información**: las playlists se listan con `--flat-playlist` (rápido), limitadas por
  `YTDLP_PLAYLIST_LIMIT`.
- **Video + audio**: mejor calidad hasta `YTDLP_MAX_HEIGHT` (1080 por defecto), prefiriendo H.264 + AAC
  para que el MP4 se reproduzca en cualquier dispositivo.
- **Audio**: MP3 con la mejor calidad VBR, metadatos y carátula.
- Se rechazan transmisiones en vivo y se descarga un solo video aunque la URL sea de una playlist.
- YouTube: se usa Node.js como runtime JS para resolver los desafíos del reproductor. Si aparece
  "Sign in to confirm you're not a bot", exporta tus cookies y configura `YTDLP_COOKIES_FILE`.
