FROM node:22-alpine

# Instalamos dependencias de sistema y python
RUN apk add --no-cache \
    ffmpeg \
    jq \
    python3 \
    py3-pip \
    && python3 -m venv /opt/venv

# Usamos el entorno virtual para instalar yt-dlp y el soporte de impersonate
RUN /opt/venv/bin/pip install --no-cache-dir yt-dlp[curl-cffi]

# Añadimos el venv al PATH para usar yt-dlp directamente
ENV PATH="/opt/venv/bin:$PATH"

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json ./
COPY .env ./
COPY src/ ./src
COPY public/ ./public
COPY views/ ./views

RUN npm install --target_arch=x64 --target_platform=linux

# Puerto por defecto, puede ser sobrescrito por .env en tiempo de ejecución
ENV APP_PORT=3000
EXPOSE 3000

CMD ["sh", "-c", "npm rebuild esbuild && npm run dev"]
