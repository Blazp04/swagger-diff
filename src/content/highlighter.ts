import type { DiffResult, Change } from '../services/diffService';

const COLORS = {
    added: '#c6efce',
    addedBorder: '#006100',
    modified: '#ffeb9c',
    modifiedBorder: '#9c6500',
    removed: '#ffc7ce',
    removedBorder: '#9c0006',
    paramAdded: '#c6efce',
    paramRemoved: '#ffc7ce',
    paramModified: '#ffeb9c',
} as const;

const HIGHLIGHT_ATTR = 'data-swagger-diff';

interface OpblockInfo {
    element: HTMLElement;
    path: string;
    method: string;
}

function findOpblocks(): OpblockInfo[] {
    const results: OpblockInfo[] = [];
    const opblocks = document.querySelectorAll('.opblock');

    for (const el of opblocks) {
        const element = el as HTMLElement;

        // Extract HTTP method from class name
        const methodMatch = element.className.match(
            /opblock-(get|post|put|delete|patch|options|head)/i
        );
        if (!methodMatch) continue;
        const method = methodMatch[1].toLowerCase();

        // Extract path from data-path attribute or summary text
        const pathEl = element.querySelector('.opblock-summary-path, [data-path]');
        let path = '';
        if (pathEl) {
            path =
                (pathEl as HTMLElement).dataset.path ||
                pathEl.textContent?.trim() ||
                '';
        }

        if (!path) {
            const spans = element.querySelectorAll('.opblock-summary span');
            for (const span of spans) {
                const text = span.textContent?.trim() || '';
                if (text.startsWith('/')) {
                    path = text;
                    break;
                }
            }
        }

        if (path) {
            path = path.replace(/\u200B/g, '').trim();
            results.push({ element, path, method });
        }
    }

    return results;
}

function applyRouteHighlight(
    element: HTMLElement,
    type: 'added' | 'modified' | 'removed',
    changes?: Change[]
) {
    const color = COLORS[type];
    const borderColor = COLORS[`${type}Border` as keyof typeof COLORS] as string;

    element.setAttribute(HIGHLIGHT_ATTR, 'true');
    element.dataset.originalBg = element.style.backgroundColor;
    element.dataset.originalBorder = element.style.border;
    element.dataset.originalBoxShadow = element.style.boxShadow;

    element.style.backgroundColor = color;
    element.style.border = `2px solid ${borderColor}`;
    element.style.boxShadow = `0 0 8px ${borderColor}40`;
    element.style.borderRadius = '4px';
    element.style.transition = 'all 0.3s ease';

    // Add a badge
    const existingBadge = element.querySelector('.swagger-diff-badge');
    if (existingBadge) existingBadge.remove();

    const badge = document.createElement('div');
    badge.className = 'swagger-diff-badge';
    badge.style.cssText = `
    position: absolute;
    top: -8px;
    right: 8px;
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 11px;
    font-weight: 700;
    color: ${borderColor};
    background: ${color};
    border: 1px solid ${borderColor};
    z-index: 100;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  `;
    badge.textContent =
        type === 'added'
            ? '+ NEW'
            : type === 'removed'
                ? '− REMOVED'
                : '~ CHANGED';

    element.style.position = 'relative';
    element.appendChild(badge);

    if (type === 'modified' && changes) {
        highlightParameters(element, changes);
    }
}

function highlightParameters(opblock: HTMLElement, changes: Change[]) {
    const paramRows = opblock.querySelectorAll(
        '.parameters .parameter, tr[class*="parameter"], .parameter__name'
    );

    for (const row of paramRows) {
        const nameEl =
            row.querySelector('.parameter__name, .param-name') || row;
        const paramName = nameEl?.textContent
            ?.trim()
            .replace(/\*/g, '')
            .trim();

        if (!paramName) continue;

        const change = changes.find(
            c => c.type === 'parameter' && c.name === paramName
        );
        if (change) {
            const rowEl = (row.closest('tr') ||
                row.closest('.parameter') ||
                row) as HTMLElement;
            rowEl.setAttribute(HIGHLIGHT_ATTR, 'true');
            rowEl.dataset.originalBg = rowEl.style.backgroundColor;

            const paramColor =
                change.action === 'added'
                    ? COLORS.paramAdded
                    : change.action === 'removed'
                        ? COLORS.paramRemoved
                        : COLORS.paramModified;

            rowEl.style.backgroundColor = paramColor;
            rowEl.style.transition = 'all 0.3s ease';

            // Small inline indicator
            const existing = nameEl?.querySelector('.swagger-diff-badge');
            if (existing) existing.remove();

            const indicator = document.createElement('span');
            indicator.className = 'swagger-diff-badge';
            indicator.style.cssText = `
        display: inline-block;
        margin-left: 6px;
        padding: 1px 5px;
        border-radius: 6px;
        font-size: 10px;
        font-weight: 600;
        color: white;
        background: ${change.action === 'added' ? '#006100' : change.action === 'removed' ? '#9c0006' : '#9c6500'};
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      `;
            indicator.textContent =
                change.action === 'added'
                    ? '+'
                    : change.action === 'removed'
                        ? '−'
                        : '~';
            nameEl?.appendChild(indicator);
        }
    }

    // Highlight response / request body sections if changed
    const responseSection = opblock.querySelector(
        '.responses-wrapper, .responses-inner'
    );
    const bodySection = opblock.querySelector('.body-param, .request-body');

    const hasResponseChange = changes.some(c => c.type === 'response');
    const hasBodyChange = changes.some(c => c.type === 'requestBody');

    if (hasResponseChange && responseSection) {
        const el = responseSection as HTMLElement;
        el.style.backgroundColor = COLORS.paramModified;
        el.setAttribute(HIGHLIGHT_ATTR, 'true');
    }
    if (hasBodyChange && bodySection) {
        const el = bodySection as HTMLElement;
        el.style.backgroundColor = COLORS.paramModified;
        el.setAttribute(HIGHLIGHT_ATTR, 'true');
    }
}

/* ------ Mutation observer: re-highlight params when opblocks expand ------ */
let observer: MutationObserver | null = null;

function setupMutationObserver(diff: DiffResult) {
    if (observer) observer.disconnect();

    const modifiedMap = new Map(
        diff.modifiedRoutes.map(r => [`${r.method}:${r.path}`, r.changes])
    );

    observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            if (mutation.type !== 'childList' || mutation.addedNodes.length === 0)
                continue;

            const target = mutation.target as HTMLElement;
            const opblock = target.closest?.('.opblock') as HTMLElement | null;
            if (!opblock || !opblock.getAttribute(HIGHLIGHT_ATTR)) continue;

            const methodMatch = opblock.className.match(
                /opblock-(get|post|put|delete|patch|options|head)/i
            );
            const pathEl = opblock.querySelector(
                '.opblock-summary-path, [data-path]'
            );
            if (!methodMatch || !pathEl) continue;

            const method = methodMatch[1].toLowerCase();
            const path = (
                (pathEl as HTMLElement).dataset.path ||
                pathEl.textContent?.trim() ||
                ''
            )
                .replace(/\u200B/g, '')
                .trim();
            const key = `${method}:${path}`;

            if (modifiedMap.has(key)) {
                setTimeout(() => highlightParameters(opblock, modifiedMap.get(key)!), 150);
            }
        }
    });

    const swaggerUi = document.querySelector('#swagger-ui, .swagger-ui');
    if (swaggerUi) {
        observer.observe(swaggerUi, { childList: true, subtree: true });
    }
}

/* ------ Public API ------ */

export function applyHighlights(diff: DiffResult): void {
    clearHighlights();

    const opblocks = findOpblocks();

    const addedSet = new Set(
        diff.addedRoutes.map(r => `${r.method}:${r.path}`)
    );
    const removedSet = new Set(
        diff.removedRoutes.map(r => `${r.method}:${r.path}`)
    );
    const modifiedMap = new Map(
        diff.modifiedRoutes.map(r => [`${r.method}:${r.path}`, r.changes])
    );

    for (const { element, path, method } of opblocks) {
        const key = `${method}:${path}`;
        if (addedSet.has(key)) {
            applyRouteHighlight(element, 'added');
        } else if (removedSet.has(key)) {
            applyRouteHighlight(element, 'removed');
        } else if (modifiedMap.has(key)) {
            applyRouteHighlight(element, 'modified', modifiedMap.get(key));
        }
    }

    setupMutationObserver(diff);
}

export function clearHighlights(): void {
    if (observer) {
        observer.disconnect();
        observer = null;
    }

    // Remove all badges / indicators we injected
    document
        .querySelectorAll('.swagger-diff-badge')
        .forEach(b => b.remove());

    // Restore original inline styles
    const highlighted = document.querySelectorAll(`[${HIGHLIGHT_ATTR}]`);
    for (const el of highlighted) {
        const h = el as HTMLElement;
        h.style.backgroundColor = h.dataset.originalBg || '';
        h.style.border = h.dataset.originalBorder || '';
        h.style.boxShadow = h.dataset.originalBoxShadow || '';
        h.removeAttribute(HIGHLIGHT_ATTR);
        delete h.dataset.originalBg;
        delete h.dataset.originalBorder;
        delete h.dataset.originalBoxShadow;
    }
}
