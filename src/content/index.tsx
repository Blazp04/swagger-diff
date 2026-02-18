import { StrictMode, Component, type ReactNode, type ErrorInfo } from 'react';
import { createRoot } from 'react-dom/client';
import { SwaggerDiffToolbar } from './SwaggerDiffToolbar';

/* ── Error Boundary ──────────────────────────────────────────── */
interface ErrorBoundaryState {
    hasError: boolean;
}

class SwaggerDiffErrorBoundary extends Component<
    { children: ReactNode },
    ErrorBoundaryState
> {
    constructor(props: { children: ReactNode }) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(): ErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('[Swagger Diff] Render error:', error, info.componentStack);
    }

    render() {
        if (this.state.hasError) {
            return null; // fail silently — don't break the host page
        }
        return this.props.children;
    }
}

/* ── Page detection ──────────────────────────────────────────── */
function isSwaggerPage(): boolean {
    return !!(
        document.querySelector('#swagger-ui') ||
        document.querySelector('.swagger-ui') ||
        document.querySelector('.swagger-section') ||
        document.title.toLowerCase().includes('swagger')
    );
}

function mount() {
    // Guard against double-injection
    if (document.getElementById('swagger-diff-root')) return;

    const container = document.createElement('div');
    container.id = 'swagger-diff-root';
    container.style.cssText = [
        'all: initial',
        'position: fixed',
        'bottom: 0',
        'right: 0',
        'z-index: 99999',
        'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    ].join(';');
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

function init() {
    if (isSwaggerPage()) {
        mount();
        return;
    }

    // Swagger UI may render after the initial load – retry for up to 10 s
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

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
