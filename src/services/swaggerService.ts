import type { SwaggerSpec } from '../types/swagger';

export interface Snapshot {
    id: string;
    label: string;
    url: string;
    timestamp: number;
    data: SwaggerSpec;
    origin: string;
}

const MAX_HISTORY = 20;
const IDB_NAME = 'SwaggerDiffDB';
const IDB_STORE = 'snapshots';
const IDB_VERSION = 1;

// ---------------------------------------------------------------------------
// IndexedDB – the ONLY storage backend (no chrome.storage, no localStorage)
// Works regardless of extension context, supports hundreds of MB.
// ---------------------------------------------------------------------------

let _dbPromise: Promise<IDBDatabase> | null = null;

function openIDB(): Promise<IDBDatabase> {
    if (!_dbPromise) {
        _dbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open(IDB_NAME, IDB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE);
                }
            };
            req.onsuccess = () => {
                const db = req.result;
                // If the browser garbage-collects the connection, invalidate the
                // cached promise so the next call will re-open it.
                db.onclose = () => { _dbPromise = null; };
                resolve(db);
            };
            req.onerror = () => {
                _dbPromise = null;
                reject(req.error);
            };
        });
    }
    return _dbPromise;
}

async function idbGet<T>(key: string): Promise<T | undefined> {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
    });
}

async function idbSet(key: string, value: unknown): Promise<void> {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function idbDelete(key: string): Promise<void> {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

// ---------------------------------------------------------------------------
// Key helpers
// ---------------------------------------------------------------------------
function getStorageKey(): string {
    const origin = window.location.origin;
    const pathname = window.location.pathname.replace(/\/?(index\.html|#.*)?$/, '');
    return `swagger_snapshot:${origin}${pathname}`;
}

function getHistoryKey(): string {
    return `${getStorageKey()}:history`;
}

function generateId(): string {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function resolveUrl(url: string): string {
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return new URL(url, window.location.origin).href;
}

function readSwaggerConfigFromDOM(): string | null {
    // Try reading the spec URL from DOM elements that Swagger UI populates
    // 1. Check for a link/script tag with swagger spec URL
    const specLinks = document.querySelectorAll(
        'script[src*="swagger"], link[href*="swagger.json"], a[href*="swagger.json"]'
    );
    for (const el of specLinks) {
        const href = el.getAttribute('href') || el.getAttribute('src') || '';
        if (href.includes('swagger.json') || href.includes('api-docs')) {
            return href;
        }
    }

    // 2. Check for data attributes on the swagger-ui container
    const swaggerContainer = document.querySelector('#swagger-ui, [data-url]');
    if (swaggerContainer) {
        const dataUrl = swaggerContainer.getAttribute('data-url');
        if (dataUrl) return dataUrl;
    }

    // 3. Look for the spec URL in inline script tags (read text, don't execute)
    const scripts = document.querySelectorAll('script:not([src])');
    for (const script of scripts) {
        const text = script.textContent || '';
        // Match patterns like: url: "...", url: '...', SwaggerUIBundle({url: "..."})
        const urlMatch = text.match(
            /url\s*[:=]\s*["']([^"']+(?:swagger|api-docs|openapi)[^"']*)["']/i
        );
        if (urlMatch?.[1]) return urlMatch[1];
    }

    return null;
}

export async function detectSwaggerJsonUrl(): Promise<string | null> {
    // 1. Try reading from Swagger UI's topbar input
    const topbarInput = document.querySelector(
        '.topbar input[type="text"], .download-url-input'
    ) as HTMLInputElement | null;
    if (topbarInput?.value) {
        return resolveUrl(topbarInput.value);
    }

    // 2. Try reading Swagger UI config from DOM (CSP-safe, no inline script injection)
    const configUrl = readSwaggerConfigFromDOM();
    if (configUrl) return resolveUrl(configUrl);

    // 3. Probe common URL patterns
    const origin = window.location.origin;
    const pathname = window.location.pathname;
    const basePath = pathname.replace(/\/?(index\.html|#.*)?$/, '');

    const candidates = [
        `${origin}${basePath}/v1/swagger.json`,
        `${origin}${basePath}/v2/swagger.json`,
        `${origin}${basePath}/swagger.json`,
        `${origin}/swagger/v1/swagger.json`,
        `${origin}/swagger/v2/swagger.json`,
        `${origin}/swagger/swagger.json`,
        `${origin}/v2/api-docs`,
        `${origin}/v3/api-docs`,
    ];

    // deduplicate
    const seen = new Set<string>();
    const unique = candidates.filter(c => { if (seen.has(c)) return false; seen.add(c); return true; });

    for (const candidate of unique) {
        try {
            const resp = await fetch(candidate, { method: 'HEAD' });
            if (resp.ok) return candidate;
        } catch {
            // continue probing
        }
    }

    return null;
}

export async function fetchSwaggerJson(url: string): Promise<SwaggerSpec> {
    const response = await fetch(url, {
        headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
        throw new Error(`Failed to fetch: ${response.status} ${response.statusText}`);
    }
    return response.json() as Promise<SwaggerSpec>;
}

export async function saveSnapshot(url: string, data: SwaggerSpec, label?: string): Promise<Snapshot> {
    const snapshot: Snapshot = {
        id: generateId(),
        label: label || new Date().toLocaleString(),
        url,
        timestamp: Date.now(),
        data,
        origin: window.location.origin,
    };
    const key = getStorageKey();
    const histKey = getHistoryKey();

    const history: Snapshot[] = (await idbGet<Snapshot[]>(histKey)) || [];
    history.unshift(snapshot);
    if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
    await idbSet(key, snapshot);
    await idbSet(histKey, history);

    return snapshot;
}

export async function loadSnapshot(): Promise<Snapshot | null> {
    const key = getStorageKey();
    return (await idbGet<Snapshot>(key)) || null;
}

export async function loadHistory(): Promise<Snapshot[]> {
    const histKey = getHistoryKey();
    return (await idbGet<Snapshot[]>(histKey)) || [];
}

export async function deleteSnapshotById(id: string): Promise<void> {
    const key = getStorageKey();
    const histKey = getHistoryKey();

    let history: Snapshot[] = (await idbGet<Snapshot[]>(histKey)) || [];
    history = history.filter(s => s.id !== id);
    await idbSet(histKey, history);

    const latest = await idbGet<Snapshot>(key);
    if (latest && latest.id === id) {
        if (history[0]) {
            await idbSet(key, history[0]);
        } else {
            await idbDelete(key);
        }
    }
}

export async function clearSnapshot(): Promise<void> {
    const key = getStorageKey();
    const histKey = getHistoryKey();
    await idbDelete(key);
    await idbDelete(histKey);
}
