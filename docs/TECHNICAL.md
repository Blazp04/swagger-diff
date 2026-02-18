# Swagger Diff - Technical Documentation

In-depth technical documentation for developers working on or extending the Swagger Diff Chrome extension.

## Architecture Overview

### Extension Type: Content Script

Swagger Diff is implemented as a **content script** Chrome extension that:
- Injects React components directly into Swagger UI pages
- Operates in the same DOM context as the host page
- Uses IndexedDB for persistent storage
- Requires no backend or external services

### Technology Stack

| Component | Technology | Version | Purpose |
|-----------|-----------|---------|---------|
| UI Framework | React | 18.x | Component-based UI |
| Language | TypeScript | 5.x | Type safety |
| Build Tool | Vite | 5.x | Fast builds, HMR |
| Storage | IndexedDB | Native | Client-side persistence |
| Icons | Lucide React | Latest | Consistent icon set |
| Extension API | Manifest V3 | - | Modern Chrome API |

## Project Structure

```
swagger-chrome-diff/
├── public/                      # Static assets copied to dist/
│   ├── manifest.json            # Extension manifest (MV3)
│   └── background.js            # Service worker (minimal)
│
├── src/
│   ├── content/                 # Content script entry & components
│   │   ├── index.tsx            # Injection, mounting, lifecycle
│   │   ├── SwaggerDiffToolbar.tsx  # Main UI component (1300+ lines)
│   │   └── highlighter.ts       # DOM manipulation for inline highlights
│   │
│   ├── services/                # Business logic & data access
│   │   ├── swaggerService.ts    # Snapshot CRUD, history, fetch
│   │   └── diffService.ts       # Diff algorithm, change detection
│   │
│   ├── types/                   # TypeScript definitions
│   │   ├── swagger.ts           # Swagger/OpenAPI types
│   │   └── global.d.ts          # Global augmentations
│   │
│   └── assets/                  # Images, fonts, styles
│
├── dist/                        # Build output (git-ignored)
│   ├── manifest.json
│   ├── background.js
│   ├── content.js               # Bundled content script
│   └── assets/                  # Bundled CSS, fonts, etc.
│
├── docs/                        # Documentation
│   ├── USER_GUIDE.md
│   ├── TECHNICAL.md             # This file
│   └── images/                  # Screenshots
│
├── eslint.config.js             # ESLint configuration
├── tsconfig.json                # TypeScript base config
├── tsconfig.app.json            # App-specific TS config
├── tsconfig.node.json           # Node-specific TS config
├── vite.config.ts               # Vite build configuration
└── package.json
```

## Key Modules

### 1. Content Script (`src/content/index.tsx`)

**Purpose:** Entry point that detects Swagger pages and mounts the React app.

**Key Functions:**

#### `isSwaggerPage(): boolean`
Detects if the current page is a Swagger UI:
```typescript
function isSwaggerPage(): boolean {
    return !!(
        document.querySelector('#swagger-ui') ||
        document.querySelector('.swagger-ui') ||
        document.querySelector('.swagger-section') ||
        document.title.toLowerCase().includes('swagger')
    );
}
```

**Detection Strategy:**
1. Checks for common Swagger UI selectors
2. Falls back to title matching
3. Called immediately on page load
4. Retries every 1 second for up to 10 seconds (handles lazy-loaded Swagger UI)

#### `mount(): void`
Creates and mounts the React root:
```typescript
function mount() {
    if (document.getElementById('swagger-diff-root')) return; // Guard
    
    const container = document.createElement('div');
    container.id = 'swagger-diff-root';
    container.style.cssText = '...'; // Isolated styles
    document.body.appendChild(container);
    
    const root = createRoot(container);
    root.render(
        <StrictMode>
            <SwaggerDiffErrorBoundary>
                <SwaggerDiffToolbar />
            </SwaggerDiffErrorBoundary>
        </StrictMode>
    );
}
```

**Key Details:**
- Uses `createRoot` (React 18 API)
- Wrapped in `StrictMode` for dev checks
- Error boundary prevents crashes from breaking the host page
- Container has `all: initial` to prevent style bleeding
- High z-index (99999) to stay on top

#### `init(): void`
Initialization logic with retry mechanism:
```typescript
function init() {
    if (isSwaggerPage()) {
        mount();
        return;
    }
    
    // Retry for up to 10 seconds
    let elapsed = 0;
    const interval = setInterval(() => {
        elapsed += 1000;
        if (isSwaggerPage()) {
            clearInterval(interval);
            mount();
        } else if (elapsed >= 10_000) {
            clearInterval(interval);
        }
    }, 1000);
}
```

**Lifecycle:**
```
Page Load → DOMContentLoaded → init() → Retry Loop → mount()
```

### 2. Main UI (`src/content/SwaggerDiffToolbar.tsx`)

**Purpose:** The primary React component with all UI logic.

**State Management:**

```typescript
type Status = 'idle' | 'loading' | 'snapshot-saved' | 'diff-active' | 'error';

// Local state hooks
const [status, setStatus] = useState<Status>('idle');
const [swaggerUrl, setSwaggerUrl] = useState('');
const [currentSnapshot, setCurrentSnapshot] = useState<Snapshot | null>(null);
const [diff, setDiff] = useState<DiffResult | null>(null);
const [history, setHistory] = useState<Snapshot[]>([]);
const [toasts, setToasts] = useState<Toast[]>([]);
const [isExpanded, setIsExpanded] = useState(false);
const [label, setLabel] = useState('');
const [showHistory, setShowHistory] = useState(false);
```

**Key Flows:**

#### Taking a Snapshot
```
User clicks "Snapshot" → handleSnapshot() → fetchSwaggerJson() →
saveSnapshot() → IndexedDB → UI updates → Toast notification
```

```typescript
const handleSnapshot = async () => {
    setStatus('loading');
    try {
        const url = swaggerUrl || detectedUrl;
        const data = await fetchSwaggerJson(url);
        const snapshot = await saveSnapshot(url, data, label.trim() || undefined);
        setCurrentSnapshot(snapshot);
        setStatus('snapshot-saved');
        showToast('Snapshot saved!', 'success');
    } catch (err) {
        setStatus('error');
        showToast(`Failed: ${err.message}`, 'error');
    }
};
```

#### Computing Diff
```
User clicks "Compare" → handleCompare() → fetchSwaggerJson() →
computeDiff() → applyHighlights() → UI updates
```

```typescript
const handleCompare = async () => {
    if (!currentSnapshot) return;
    
    setStatus('loading');
    try {
        const url = swaggerUrl || detectedUrl;
        const currentData = await fetchSwaggerJson(url);
        const diffResult = computeDiff(currentSnapshot.data, currentData);
        setDiff(diffResult);
        applyHighlights(diffResult);
        setStatus('diff-active');
    } catch (err) {
        setStatus('error');
        showToast(`Compare failed: ${err.message}`, 'error');
    }
};
```

**UI Components:**

1. **FAB (Floating Action Button)** - Collapsed state, shows badge with snapshot count
2. **Toolbar** - Expanded state with all controls
3. **Toast Notifications** - Temporary feedback messages
4. **History Panel** - List of saved snapshots
5. **Diff Summary** - Added/changed/removed counts
6. **Detail Panels** - Expandable lists of routes and changes

### 3. Swagger Service (`src/services/swaggerService.ts`)

**Purpose:** Handles all data operations (fetch, save, load, delete).

**IndexedDB Wrapper:**

```typescript
const IDB_NAME = 'SwaggerDiffDB';
const IDB_STORE = 'snapshots';
const MAX_HISTORY = 20;

async function openIDB(): Promise<IDBDatabase> { /* ... */ }
async function idbGet<T>(key: string): Promise<T | undefined> { /* ... */ }
async function idbSet(key: string, value: unknown): Promise<void> { /* ... */ }
async function idbDelete(key: string): Promise<void> { /* ... */ }
```

**Key Functions:**

#### `detectSwaggerJsonUrl(): string | null`
Auto-detects Swagger JSON URL from the page:
```typescript
export function detectSwaggerJsonUrl(): string | null {
    // Check window globals (Swagger UI configuration)
    if (typeof window !== 'undefined') {
        const swaggerUI = (window as any).ui;
        if (swaggerUI?.specActions) {
            const spec = swaggerUI.getState().spec.url;
            if (spec) return resolveUrl(spec);
        }
    }
    
    // Parse <script> tags for configUrl
    // Look for links to .json files
    // Check meta tags
    
    return null;
}
```

#### `saveSnapshot(url, data, label?): Promise<Snapshot>`
Saves a snapshot with automatic history management:
```typescript
export async function saveSnapshot(
    url: string,
    data: SwaggerSpec,
    label?: string
): Promise<Snapshot> {
    const snapshot: Snapshot = {
        id: generateId(),
        label: label || '',
        url,
        timestamp: Date.now(),
        data,
        origin: window.location.origin,
    };
    
    // Save current snapshot
    await idbSet(getStorageKey(), snapshot);
    
    // Update history (max 20)
    const history = await loadHistory();
    history.unshift(snapshot);
    if (history.length > MAX_HISTORY) {
        history.splice(MAX_HISTORY);
    }
    await idbSet(getHistoryKey(), history);
    
    return snapshot;
}
```

**Storage Keys:**
```
swagger_snapshot:{origin}{pathname}          # Current snapshot
swagger_snapshot:{origin}{pathname}:history  # Array of historical snapshots
```

### 4. Diff Service (`src/services/diffService.ts`)

**Purpose:** Computes differences between two Swagger specifications.

**Core Algorithm:**

```typescript
export function computeDiff(
    oldSpec: SwaggerSpec,
    newSpec: SwaggerSpec
): DiffResult {
    const result: DiffResult = {
        addedRoutes: [],
        removedRoutes: [],
        modifiedRoutes: [],
    };
    
    const oldRoutes = extractRoutes(oldSpec);
    const newRoutes = extractRoutes(newSpec);
    
    // Find added routes (in new, not in old)
    for (const route of newRoutes) {
        if (!routeExists(route, oldRoutes)) {
            result.addedRoutes.push(route);
        }
    }
    
    // Find removed routes (in old, not in new)
    for (const route of oldRoutes) {
        if (!routeExists(route, newRoutes)) {
            result.removedRoutes.push(route);
        }
    }
    
    // Find modified routes (in both, but different)
    for (const newRoute of newRoutes) {
        const oldRoute = findRoute(newRoute, oldRoutes);
        if (oldRoute) {
            const changes = detectChanges(oldRoute, newRoute);
            if (changes.length > 0) {
                result.modifiedRoutes.push({
                    ...newRoute,
                    changes,
                });
            }
        }
    }
    
    return result;
}
```

**Change Detection:**

```typescript
function detectChanges(
    oldOp: SwaggerOperation,
    newOp: SwaggerOperation
): Change[] {
    const changes: Change[] = [];
    
    // Compare parameters
    changes.push(...compareParameters(oldOp.parameters, newOp.parameters));
    
    // Compare responses
    changes.push(...compareResponses(oldOp.responses, newOp.responses));
    
    // Compare request body
    changes.push(...compareRequestBody(oldOp.requestBody, newOp.requestBody));
    
    return changes;
}
```

**Deep Equality Check:**

```typescript
function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a == null || b == null) return false;
    if (typeof a !== typeof b) return false;
    
    if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) return false;
        return a.every((item, i) => deepEqual(item, b[i]));
    }
    
    if (typeof a === 'object' && typeof b === 'object') {
        const aObj = a as Record<string, unknown>;
        const bObj = b as Record<string, unknown>;
        const aKeys = Object.keys(aObj);
        const bKeys = Object.keys(bObj);
        
        if (aKeys.length !== bKeys.length) return false;
        return aKeys.every(key => 
            key in bObj && deepEqual(aObj[key], bObj[key])
        );
    }
    
    return false;
}
```

### 5. Highlighter (`src/content/highlighter.ts`)

**Purpose:** Manipulates Swagger UI DOM to add visual indicators.

**Key Functions:**

#### `applyHighlights(diff: DiffResult): void`
Injects badges into Swagger UI:
```typescript
export function applyHighlights(diff: DiffResult): void {
    clearHighlights(); // Remove old highlights
    
    // Highlight added routes (green)
    for (const route of diff.addedRoutes) {
        const element = findRouteElement(route.path, route.method);
        if (element) {
            element.style.backgroundColor = 'rgba(183, 255, 216, 0.3)';
            injectBadge(element, '+ NEW', '#2d8f5a');
        }
    }
    
    // Highlight modified routes (yellow)
    for (const route of diff.modifiedRoutes) {
        const element = findRouteElement(route.path, route.method);
        if (element) {
            element.style.backgroundColor = 'rgba(255, 243, 183, 0.3)';
            injectBadge(element, '⚠ CHANGED', '#8c6a1a');
        }
    }
}
```

#### `findRouteElement(path, method): HTMLElement | null`
Locates the DOM element for a specific route:
```typescript
function findRouteElement(path: string, method: string): HTMLElement | null {
    // Swagger UI structure: .opblock[data-method="get"]
    const blocks = document.querySelectorAll('.opblock');
    
    for (const block of blocks) {
        const pathElem = block.querySelector('.opblock-summary-path');
        const methodElem = block.querySelector('.opblock-summary-method');
        
        if (
            pathElem?.textContent?.includes(path) &&
            methodElem?.textContent?.toLowerCase() === method.toLowerCase()
        ) {
            return block as HTMLElement;
        }
    }
    
    return null;
}
```

## Data Flow

### Taking a Snapshot

```
┌──────────────┐
│  User Click  │
└──────┬───────┘
       │
       ▼
┌──────────────────────┐
│  SwaggerDiffToolbar  │
│  handleSnapshot()    │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────┐
│  swaggerService      │
│  fetchSwaggerJson()  │
└──────┬───────────────┘
       │ HTTP GET
       ▼
┌──────────────────┐
│  Swagger JSON    │
│  (Remote API)    │
└──────┬───────────┘
       │
       ▼
┌──────────────────────┐
│  swaggerService      │
│  saveSnapshot()      │
└──────┬───────────────┘
       │
       ▼
┌──────────────────┐
│  IndexedDB       │
│  (Browser)       │
└──────┬───────────┘
       │
       ▼
┌──────────────────────┐
│  UI Update           │
│  Toast Notification  │
└──────────────────────┘
```

### Computing a Diff

```
┌──────────────┐
│  User Click  │
│  "Compare"   │
└──────┬───────┘
       │
       ▼
┌──────────────────────┐
│  Fetch current spec  │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────┐
│  Load saved snapshot │
│  from IndexedDB      │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────┐
│  diffService         │
│  computeDiff()       │
└──────┬───────────────┘
       │
       ├─► Added routes
       ├─► Removed routes
       └─► Modified routes
           │
           ▼
       ┌──────────────────┐
       │  highlighter     │
       │  applyHighlights()│
       └──────┬───────────┘
              │
              ▼
       ┌──────────────────┐
       │  DOM Manipulation│
       │  (Swagger UI)    │
       └──────┬───────────┘
              │
              ▼
       ┌──────────────────┐
       │  UI Update       │
       │  Show diff stats │
       └──────────────────┘
```

## Build Configuration

### Vite Config (`vite.config.ts`)

```typescript
export default defineConfig({
    build: {
        outDir: 'dist',
        rollupOptions: {
            input: {
                content: 'src/content/index.tsx',
            },
            output: {
                entryFileNames: '[name].js',
                format: 'iife', // Immediately Invoked Function Expression
            },
        },
    },
    // ... other config
});
```

**Key Points:**
- Output format: `iife` (works in content script context)
- Single entry point: `content.tsx`
- No code splitting (content scripts must be a single file)
- Asset inlining for CSS and small images

### Manifest V3 (`public/manifest.json`)

```json
{
    "manifest_version": 3,
    "name": "Swagger Diff",
    "version": "1.0.0",
    "permissions": ["activeTab", "scripting"],
    "host_permissions": ["<all_urls>"],
    "content_scripts": [{
        "matches": [
            "*://*/*swagger*",
            "*://*/*api-docs*",
            "*://*/*openapi*"
        ],
        "js": ["content.js"],
        "run_at": "document_idle"
    }]
}
```

**Permissions:**
- `activeTab` - Access to current tab
- `scripting` - Programmatic injection (unused currently)
- `<all_urls>` - Fetch Swagger JSON from any domain

**Match Patterns:**
- Wildcards match common Swagger URL patterns
- `document_idle` - Inject after DOM is ready but before window.onload

## Performance Considerations

### Bottlenecks

1. **Large API Specs** - Specs with 500+ routes slow down:
   - Diff computation (synchronous, O(n²) in worst case)
   - DOM manipulation (many `querySelector` calls)
   - React re-renders (large lists)

2. **Network Latency** - Fetching remote Swagger JSON can be slow
   - No caching currently
   - No timeout handling

3. **IndexedDB Operations** - Async but can be slow with large data
   - Each snapshot can be several MB
   - 20 snapshots = potentially 100+ MB

### Optimizations

#### Current
- Deep equality check is optimized for Swagger structure
- DOM queries are cached during highlight application
- React uses `useMemo` for expensive computations
- Icons are tree-shaken (Lucide only includes used icons)

#### Possible Improvements
- **Web Workers** - Move diff computation off main thread
- **Virtual Scrolling** - For large route lists
- **Request Caching** - Cache fetched Swagger JSON for 5 minutes
- **Incremental Diff** - Only compare changed sections
- **Compression** - gzip snapshots before storing

## Security Considerations

### Content Script Isolation

**Good:**
- Runs in page context, not extension context
- No direct access to extension APIs
- No message passing to background script

**Risks:**
- Host page can interfere with our DOM
- XSS vulnerabilities if we render untrusted content
- CORS restrictions when fetching remote URLs

**Mitigations:**
- Use `textContent` instead of `innerHTML`
- Sanitize all user inputs
- Use CSP (Content Security Policy)

### Data Storage

**Good:**
- Data stored per-origin (can't leak across sites)
- IndexedDB is domain-scoped
- No cloud storage or external services

**Risks:**
- Malicious page could access IndexedDB
- No encryption at rest
- Snapshots may contain sensitive API info

**Mitigations:**
- Warn users about storing sensitive data
- Consider encryption option in future
- Clear data on logout (if applicable)

## Testing Strategy

### Current State
- ❌ No unit tests
- ❌ No integration tests
- ❌ No E2E tests

### Recommended Tests

#### Unit Tests (Jest + React Testing Library)

```typescript
// Example: diffService.test.ts
describe('computeDiff', () => {
    it('should detect added routes', () => {
        const oldSpec = { paths: { '/users': { get: {} } } };
        const newSpec = { paths: { '/users': { get: {} }, '/posts': { get: {} } } };
        const diff = computeDiff(oldSpec, newSpec);
        expect(diff.addedRoutes).toHaveLength(1);
        expect(diff.addedRoutes[0].path).toBe('/posts');
    });
    
    it('should detect removed routes', () => { /* ... */ });
    it('should detect modified parameters', () => { /* ... */ });
});
```

#### Integration Tests

```typescript
// Example: snapshot-workflow.test.ts
describe('Snapshot Workflow', () => {
    it('should save and load a snapshot', async () => {
        const spec = { paths: { '/test': { get: {} } } };
        const snapshot = await saveSnapshot('http://test.com', spec);
        const loaded = await loadSnapshot();
        expect(loaded.id).toBe(snapshot.id);
    });
});
```

#### E2E Tests (Playwright + Chrome Extension Testing)

```typescript
// Example: extension.e2e.ts
test('should inject toolbar on Swagger page', async ({ page }) => {
    await page.goto('https://petstore.swagger.io/');
    const toolbar = await page.waitForSelector('#swagger-diff-root');
    expect(toolbar).toBeTruthy();
});
```

## Debugging

### Browser DevTools

1. **Console** - Check for errors, inspect state
   ```javascript
   // In console, access React component state (dev only)
   $0.__reactFiber$... // Don't rely on this
   ```

2. **Network Tab** - Verify Swagger JSON requests
3. **Application Tab** - Inspect IndexedDB
   - Storage → IndexedDB → SwaggerDiffDB → snapshots

### React DevTools

1. Install React DevTools extension
2. Inspect component tree
3. View props and state
4. Profile performance

### Extension Debugging

1. Go to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Inspect views: background page" (if applicable)
4. Check "Errors" for any extension errors

## Common Issues

### Issue: Highlights don't clear
**Cause:** Swagger UI re-renders DOM, removing our modifications
**Fix:** Re-apply highlights after user interactions

### Issue: Can't fetch remote URL (CORS)
**Cause:** Remote server doesn't allow cross-origin requests
**Fix:** Extension has `<all_urls>` permission, but server must still respond

### Issue: Detection fails on custom Swagger UI
**Cause:** Page doesn't use standard Swagger UI selectors
**Fix:** Add more detection patterns or manual URL input

## Future Enhancements

### Planned Features

1. **Export Reports**
   - JSON format
   - Markdown changelog
   - HTML report

2. **Advanced Diff Options**
   - Ignore specific fields
   - Semantic comparison (ignore description changes)
   - Compare any two snapshots (not just current vs saved)

3. **UI Improvements**
   - Dark mode
   - Customizable position and size
   - Keyboard shortcuts
   - Draggable toolbar

4. **Performance**
   - Web Worker for diff computation
   - Virtual scrolling for large lists
   - Request caching

5. **Collaboration**
   - Export/import snapshots
   - Cloud sync (optional)
   - Team workspaces

## Contributing

### Getting Started

1. Fork the repository
2. Clone your fork
3. Install dependencies: `npm install`
4. Make changes
5. Build: `npm run build`
6. Load extension in Chrome
7. Test on a Swagger UI page

### Code Style

- Use TypeScript strict mode
- Follow ESLint rules
- Use functional React components
- Prefer `const` over `let`
- Add JSDoc comments for public APIs

### Pull Request Checklist

- [ ] Code compiles without errors
- [ ] No ESLint warnings
- [ ] Tested manually on Swagger UI
- [ ] Updated documentation if needed
- [ ] Added tests for new features
- [ ] No breaking changes (or documented)

---

## Resources

- [Chrome Extension Docs](https://developer.chrome.com/docs/extensions/)
- [Manifest V3 Migration](https://developer.chrome.com/docs/extensions/mv3/intro/)
- [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
- [React 18 Docs](https://react.dev/)
- [OpenAPI Specification](https://swagger.io/specification/)

---

**Maintainer:** [Your Name]  
**Last Updated:** February 18, 2026  
**Version:** 1.0.0
