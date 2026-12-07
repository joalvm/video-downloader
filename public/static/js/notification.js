/* global lucide */

/**
 * Queue of notifications shown one at a time at the top of the page.
 *
 * Messages are always inserted with textContent (never innerHTML), so server or user
 * provided text cannot inject HTML.
 */
class Notify {
    static TYPES = {
        success: { bg: 'bg-green-600', icon: 'CircleCheck', role: 'status' },
        error: { bg: 'bg-red-600', icon: 'CircleX', role: 'alert' },
        warning: { bg: 'bg-yellow-600', icon: 'CircleAlert', role: 'status' },
        info: { bg: 'bg-blue-600', icon: 'Info', role: 'status' },
    };

    static ANIMATION_MS = 300;

    constructor(bar) {
        /** @type {HTMLElement} */
        this.bar = bar;
        /** @type {{ element: HTMLElement, duration: number }[]} */
        this.queue = [];
        /** @type {HTMLElement|null} */
        this.current = null;
    }

    /**
     * @param {string} message
     * @param {'success'|'warning'|'error'|'info'} type
     * @param {number} duration Seconds before it closes automatically.
     */
    show(message, type = 'info', duration = 3) {
        this.queue.push({ element: this.createElement(String(message), type), duration });

        if (!this.current) {
            this.showNext();
        }
    }

    /** @private */
    createElement(message, type) {
        const { bg, icon, role } = Notify.TYPES[type] || Notify.TYPES.info;
        const notification = document.createElement('div');
        const text = document.createElement('p');
        const closeBtn = document.createElement('button');

        notification.setAttribute('role', role);
        notification.className = `flex items-center gap-2 w-full max-w-xl mx-auto mt-2 px-4 py-2 rounded-lg shadow-md text-white transition-all duration-300 ease-in-out ${bg}`;
        notification.style.transform = 'translateY(-150%)';
        notification.style.opacity = '0';

        text.className = 'flex-1 text-sm font-medium break-words';
        text.textContent = message;

        closeBtn.type = 'button';
        closeBtn.className =
            'inline-flex items-center justify-center min-h-11 min-w-11 -mr-2 rounded-lg hover:bg-white/20';
        closeBtn.setAttribute('aria-label', 'Cerrar notificación');
        closeBtn.append(this.icon('X', 'w-5 h-5'));
        closeBtn.addEventListener('click', () => this.close(notification));

        notification.append(this.icon(icon, 'w-5 h-5 shrink-0'), text, closeBtn);

        return notification;
    }

    /** @private */
    icon(name, className) {
        const element = lucide.createElement(lucide[name]);

        element.setAttribute('class', className);
        element.setAttribute('aria-hidden', 'true');

        return element;
    }

    /** @private */
    showNext() {
        const next = this.queue.shift();

        if (!next) {
            this.current = null;

            return;
        }

        const { element, duration } = next;

        this.current = element;
        this.bar.append(element);

        // Force a reflow so the transition runs.
        void element.offsetHeight;
        element.style.transform = 'translateY(0)';
        element.style.opacity = '1';

        setTimeout(() => this.close(element), duration * 1000);
    }

    /** @private */
    close(element) {
        // Already closing/closed (close button + timeout can both fire).
        if (element.dataset.closing) {
            return;
        }

        element.dataset.closing = 'true';
        element.style.transform = 'translateY(-150%)';
        element.style.opacity = '0';

        setTimeout(() => {
            element.remove();

            if (this.current === element) {
                this.showNext();
            }
        }, Notify.ANIMATION_MS);
    }

    success(message, duration = 3) {
        this.show(message, 'success', duration);
    }

    warning(message, duration = 3) {
        this.show(message, 'warning', duration);
    }

    error(message, duration = 3) {
        this.show(message, 'error', duration);
    }

    info(message, duration = 3) {
        this.show(message, 'info', duration);
    }
}

const notify = new Notify(document.getElementById('notification-bar'));
