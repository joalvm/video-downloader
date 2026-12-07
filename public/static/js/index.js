/* global lucide, notify, libraryCache */
(() => {
    const form = document.getElementById('searchForm');
    const urlInput = document.getElementById('urlInput');
    const pasteBtn = document.getElementById('pasteBtn');
    const searchBtn = document.getElementById('searchBtn');
    const resultsEl = document.getElementById('results');
    const historyEl = document.getElementById('history');
    const historyEmpty = document.getElementById('historyEmpty');
    const historyCount = document.getElementById('historyCount');
    const historyBadge = document.getElementById('historyBadge');
    const historyToggle = document.getElementById('historyToggle');
    const historyClose = document.getElementById('historyClose');
    const historyPanel = document.getElementById('historyPanel');
    const historyBackdrop = document.getElementById('historyBackdrop');

    const URL_PATTERN = /^https?:\/\/[^\s"]+$/i;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const FORMATS = {
        video_audio: { label: 'Video', icon: 'Video' },
        audio: { label: 'Audio', icon: 'Music' },
    };

    const state = {
        results: [],
        history: [],
        /** `${id}:${format}` being saved on the server. */
        pending: new Set(),
    };

    // ---------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------

    function icon(name, className = 'h-5 w-5') {
        const element = lucide.createElement(lucide[name]);

        element.setAttribute('class', className);
        element.setAttribute('aria-hidden', 'true');

        return element;
    }

    function el(tag, className = '', text) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;
    }

    function humanDuration(duration) {
        const hours = Math.floor(duration / 3600);
        const minutes = Math.floor((duration % 3600) / 60);
        const seconds = Math.floor(duration % 60);

        return `${hours ? `${hours}h ` : ''}${minutes ? `${minutes}m ` : ''}${seconds}s`;
    }

    function siteLabel(item) {
        const name = item.extractor ? item.extractor.split(':')[0] : '';

        if (name && name.toLowerCase() !== 'generic') {
            return name.charAt(0).toUpperCase() + name.slice(1);
        }

        try {
            return new URL(item.sourceUrl).hostname.replace(/^www\./, '');
        } catch {
            return '';
        }
    }

    function daysLeft(item) {
        return Math.max(0, Math.ceil((new Date(item.expiresAt).getTime() - Date.now()) / DAY_MS));
    }

    function isLive(item) {
        return item.liveStatus === 'is_live' || item.liveStatus === 'is_upcoming';
    }

    async function readJson(response) {
        return response.json().catch(() => null);
    }

    function errorMessage(response, data, fallback) {
        return (data && data.message) || `${fallback} (error ${response.status})`;
    }

    // ---------------------------------------------------------------------
    // Rendering
    // ---------------------------------------------------------------------

    function renderThumbnail(item, compact) {
        const box = el(
            'div',
            `${compact ? 'w-24 self-start' : 'w-full sm:w-48'} shrink-0 aspect-video rounded-lg overflow-hidden bg-gray-100 flex items-center justify-center`,
        );
        const img = el('img', 'w-full h-full object-cover');

        img.alt = '';
        img.loading = 'lazy';
        img.src = `/api/library/${encodeURIComponent(item.id)}/thumbnail`;
        img.addEventListener('error', () => img.replaceWith(icon('Film', 'h-5 w-5 text-gray-400')), { once: true });

        box.append(img);

        return box;
    }

    function renderMeta(item, compact) {
        const parts = [siteLabel(item)];

        if (!compact) {
            parts.push(item.uploader);
        }

        parts.push(item.duration ? humanDuration(item.duration) : null);

        if (isLive(item)) {
            parts.push('En vivo');
        }

        if (compact) {
            const days = daysLeft(item);

            parts.push(days === 1 ? '1 día' : `${days} días`);
        }

        return el('p', 'mt-0.5 text-xs text-gray-500 truncate', parts.filter(Boolean).join(' · '));
    }

    const ICON_BUTTON =
        'inline-flex items-center justify-center h-8 w-8 shrink-0 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600';

    // ---------------------------------------------------------------------
    // Options menu (one shared popover for every card)
    // ---------------------------------------------------------------------

    const menu = { element: null, trigger: null };

    function closeMenu({ focusTrigger = true } = {}) {
        if (!menu.element) {
            return;
        }

        menu.element.remove();
        menu.trigger.setAttribute('aria-expanded', 'false');

        if (focusTrigger && menu.trigger.isConnected) {
            menu.trigger.focus();
        }

        menu.element = null;
        menu.trigger = null;
    }

    function menuItem({ iconName, iconClass = '', label, danger = false, disabled = false, onSelect }) {
        const item = el(
            'button',
            `flex w-full items-center gap-3 px-3 py-2 text-sm text-left whitespace-nowrap transition-colors focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed ${
                danger
                    ? 'text-red-600 hover:bg-red-50 focus:bg-red-50'
                    : 'text-gray-700 hover:bg-gray-50 focus:bg-gray-50'
            }`,
        );

        item.type = 'button';
        item.setAttribute('role', 'menuitem');
        item.disabled = disabled;
        item.append(icon(iconName, `h-4 w-4 shrink-0 ${iconClass}`), label);

        item.addEventListener('click', () => {
            closeMenu({ focusTrigger: false });
            onSelect();
        });

        return item;
    }

    function formatMenuItem(item, format) {
        const { label, icon: iconName } = FORMATS[format];
        const pending = state.pending.has(`${item.id}:${format}`);

        return menuItem({
            iconName: pending ? 'LoaderCircle' : iconName,
            iconClass: pending ? 'animate-spin' : '',
            label: `Descargar ${label.toLowerCase()}`,
            disabled: pending || isLive(item),
            onSelect: () => download(item, format),
        });
    }

    /**
     * Anchors the menu to the trigger's right edge with `right`/`top`/`bottom`, so the
     * position does not depend on the menu width (Tailwind Play CDN may generate the
     * menu classes after this runs, changing its size).
     */
    function positionMenu(list, trigger) {
        const rect = trigger.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const openUp = spaceBelow < list.offsetHeight + 12 && rect.top > spaceBelow;

        list.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;

        if (openUp) {
            list.style.bottom = `${window.innerHeight - rect.top + 4}px`;
        } else {
            list.style.top = `${rect.bottom + 4}px`;
        }
    }

    function openMenu(trigger, item) {
        closeMenu({ focusTrigger: false });

        const list = el('div', 'fixed z-[55] min-w-44 py-1 bg-white rounded-xl border border-gray-200 shadow-lg');

        list.id = 'itemMenu';
        list.setAttribute('role', 'menu');
        list.setAttribute('aria-label', `Opciones de "${item.title || 'video'}"`);
        list.append(
            formatMenuItem(item, 'video_audio'),
            formatMenuItem(item, 'audio'),
            el('div', 'my-1 border-t border-gray-100'),
            menuItem({ iconName: 'Trash2', label: 'Eliminar', danger: true, onSelect: () => removeItem(item) }),
        );

        list.addEventListener('keydown', (event) => {
            const items = [...list.querySelectorAll('[role="menuitem"]:not([disabled])')];
            const index = items.indexOf(document.activeElement);

            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;

                items[(index + step + items.length) % items.length]?.focus();
            } else if (event.key === 'Home' || event.key === 'End') {
                event.preventDefault();
                (event.key === 'Home' ? items[0] : items.at(-1))?.focus();
            } else if (event.key === 'Tab') {
                closeMenu({ focusTrigger: false });
            }
        });

        document.body.append(list);
        positionMenu(list, trigger);

        trigger.setAttribute('aria-expanded', 'true');
        menu.element = list;
        menu.trigger = trigger;

        list.querySelector('[role="menuitem"]:not([disabled])')?.focus();
    }

    function renderOptionsButton(item) {
        const busy = [...state.pending].some((key) => key.startsWith(`${item.id}:`));
        const button = el('button', `${ICON_BUTTON} -mr-1 -mt-1`);

        button.type = 'button';
        button.title = busy ? 'Guardando…' : 'Opciones';
        button.setAttribute('aria-label', `Opciones de "${item.title || 'video'}"`);
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-controls', 'itemMenu');
        button.append(icon(busy ? 'LoaderCircle' : 'EllipsisVertical', busy ? 'h-4 w-4 animate-spin' : 'h-4 w-4'));
        button.addEventListener('click', (event) => {
            event.stopPropagation();

            if (menu.trigger === button) {
                closeMenu();
            } else {
                openMenu(button, item);
            }
        });

        return button;
    }

    function renderCard(item, { compact = false } = {}) {
        const card = el(
            'article',
            compact
                ? 'flex gap-3 py-3'
                : 'flex flex-col sm:flex-row gap-4 p-4 bg-white rounded-xl border border-gray-200 shadow-sm',
        );
        const info = el('div', 'flex-1 min-w-0');
        const header = el('div', 'flex items-start gap-2');
        const text = el('div', 'flex-1 min-w-0');
        const title = el(
            'h3',
            `${compact ? 'text-sm font-medium' : 'text-base font-semibold'} text-gray-900 line-clamp-2 break-words`,
            item.title || 'Sin título',
        );

        text.append(title, renderMeta(item, compact));
        header.append(text, renderOptionsButton(item));
        info.append(header);

        if (!compact && item.description) {
            info.append(el('p', 'mt-2 text-sm text-gray-600 line-clamp-3 break-words', item.description));
        }

        card.append(renderThumbnail(item, compact), info);

        return card;
    }

    function render() {
        closeMenu({ focusTrigger: false });

        const count = state.history.length;

        resultsEl.replaceChildren(...state.results.map((item) => renderCard(item)));
        historyEl.replaceChildren(...state.history.map((item) => renderCard(item, { compact: true })));

        historyCount.textContent = count ? `(${count})` : '';
        historyBadge.textContent = String(count);
        historyBadge.classList.toggle('hidden', count === 0);
        historyToggle.setAttribute('aria-label', `Abrir historial (${count} videos)`);
        historyEmpty.classList.toggle('hidden', count > 0);
    }

    // ---------------------------------------------------------------------
    // History panel
    // ---------------------------------------------------------------------

    function isHistoryOpen() {
        return historyToggle.getAttribute('aria-expanded') === 'true';
    }

    function setHistoryOpen(open) {
        historyToggle.setAttribute('aria-expanded', String(open));
        historyPanel.inert = !open;
        historyPanel.classList.toggle('translate-x-full', !open);
        historyBackdrop.classList.toggle('opacity-0', !open);
        historyBackdrop.classList.toggle('pointer-events-none', !open);
        // Keep the page behind from scrolling while the panel is open.
        document.body.classList.toggle('overflow-hidden', open);

        if (open) {
            historyClose.focus();
            refreshHistory();
        } else {
            historyToggle.focus();
        }
    }

    /** Replaces an item (new files, dates...) everywhere it is shown. */
    function updateItem(item) {
        const replace = (list) => list.map((current) => (current.id === item.id ? item : current));

        state.results = replace(state.results);
        state.history = state.history.some((current) => current.id === item.id)
            ? replace(state.history)
            : [item, ...state.history];

        libraryCache.saveItem(item);
        render();
    }

    function setSearching(searching) {
        searchBtn.disabled = searching;
        pasteBtn.disabled = searching;
        searchBtn.replaceChildren(searching ? icon('LoaderCircle', 'h-5 w-5 animate-spin') : icon('Search'));
    }

    // ---------------------------------------------------------------------
    // Actions
    // ---------------------------------------------------------------------

    async function refreshHistory() {
        try {
            const response = await fetch('/api/library');
            const data = await readJson(response);

            if (response.ok && Array.isArray(data)) {
                libraryCache.replaceAll(data);
                state.history = data;
                render();
            }
        } catch {
            // Offline / server restarting: keep the cached history.
        }
    }

    async function search(url) {
        if (!URL_PATTERN.test(url)) {
            notify.warning('Pega un link válido (https://...)');
            urlInput.focus();

            return;
        }

        // Already searched: show it right away, then confirm with the server (it answers from its cache).
        const cached = libraryCache.getQuery(url);

        if (cached) {
            state.results = cached;
            render();
        }

        setSearching(true);

        try {
            const response = await fetch(`/api/video/info?url=${encodeURIComponent(url)}`);
            const data = await readJson(response);

            if (!response.ok || !Array.isArray(data)) {
                throw new Error(errorMessage(response, data, 'No se pudo obtener la información'));
            }

            if (!data.length) {
                throw new Error('No se encontraron videos en ese link');
            }

            libraryCache.setQuery(url, data);
            state.results = data;
            urlInput.value = '';
            render();
            refreshHistory();

            resultsEl.querySelector('button:not([disabled])')?.focus();
        } catch (error) {
            if (!cached) {
                state.results = [];
                render();
                notify.error(error.message || 'Error al obtener la información del video', 5);
                urlInput.focus();
            }
        } finally {
            setSearching(false);
        }
    }

    /** Native browser download (no blob in memory, works on phones). */
    function startBrowserDownload(url) {
        const link = el('a');

        link.href = url;
        link.download = '';
        link.style.display = 'none';
        document.body.append(link);
        link.click();
        link.remove();
    }

    async function download(item, format) {
        const key = `${item.id}:${format}`;

        if (state.pending.has(key)) {
            return;
        }

        state.pending.add(key);
        render();

        try {
            const response = await fetch(`/api/library/${encodeURIComponent(item.id)}/download`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ format }),
            });
            const data = await readJson(response);

            if (!response.ok || !data) {
                throw new Error(errorMessage(response, data, 'No se pudo descargar el video'));
            }

            // Only follow download links of this app.
            if (typeof data.url !== 'string' || !data.url.startsWith('/api/library/')) {
                throw new Error('Respuesta inválida del servidor');
            }

            state.pending.delete(key);
            updateItem(data.item);
            startBrowserDownload(data.url);
            notify.success('Descarga iniciada');
        } catch (error) {
            notify.error(error.message || 'No se pudo descargar el video', 5);
        } finally {
            state.pending.delete(key);
            render();
        }
    }

    async function removeItem(item) {
        if (!confirm(`¿Eliminar "${item.title || 'este video'}" del historial? También se borran sus archivos.`)) {
            return;
        }

        try {
            const response = await fetch(`/api/library/${encodeURIComponent(item.id)}`, { method: 'DELETE' });

            if (!response.ok && response.status !== 404) {
                throw new Error(errorMessage(response, await readJson(response), 'No se pudo eliminar'));
            }

            libraryCache.remove(item.id);
            state.history = state.history.filter((current) => current.id !== item.id);
            state.results = state.results.filter((current) => current.id !== item.id);
            render();
            notify.success('Eliminado del historial');
        } catch (error) {
            notify.error(error.message || 'No se pudo eliminar', 5);
        }
    }

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    historyToggle.addEventListener('click', () => setHistoryOpen(!isHistoryOpen()));
    historyClose.addEventListener('click', () => setHistoryOpen(false));
    historyBackdrop.addEventListener('click', () => setHistoryOpen(false));

    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') {
            return;
        }

        if (menu.element) {
            closeMenu();
        } else if (isHistoryOpen()) {
            setHistoryOpen(false);
        }
    });

    document.addEventListener('click', (event) => {
        if (menu.element && !menu.element.contains(event.target)) {
            closeMenu({ focusTrigger: false });
        }
    });

    window.addEventListener('resize', () => closeMenu({ focusTrigger: false }));
    document.addEventListener('scroll', () => closeMenu({ focusTrigger: false }), { capture: true, passive: true });

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        search(urlInput.value.trim());
    });

    pasteBtn.addEventListener('click', async () => {
        try {
            const text = (await navigator.clipboard.readText()).trim();

            if (!URL_PATTERN.test(text)) {
                notify.warning('El portapapeles no tiene un link');

                return;
            }

            urlInput.value = text;
            search(text);
        } catch {
            notify.error('No se pudo leer el portapapeles. Pega el link en el campo.');
        }
    });

    urlInput.addEventListener('paste', (event) => {
        const text = (event.clipboardData || window.clipboardData).getData('text').trim();

        if (URL_PATTERN.test(text)) {
            event.preventDefault();
            urlInput.value = text;
            search(text);
        }
    });

    // History: cached copy first, then the server (shared with other devices).
    state.history = libraryCache.list();
    render();
    refreshHistory();
})();
