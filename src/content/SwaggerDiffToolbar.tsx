import { useState, useEffect, useCallback, useRef, type CSSProperties } from 'react';
import {
    detectSwaggerJsonUrl,
    fetchSwaggerJson,
    saveSnapshot,
    loadSnapshot,
    loadHistory,
    deleteSnapshotById,
    clearSnapshot,
    type Snapshot,
} from '../services/swaggerService';
import { computeDiff, type DiffResult } from '../services/diffService';
import { applyHighlights, clearHighlights } from './highlighter';
import { countRoutes } from '../types/swagger';
import {
    Camera,
    GitCompareArrows,
    Clock,
    Eraser,
    Trash2,
    ChevronDown,
    ChevronUp,
    X,
    Check,
    Info,
    AlertCircle,
    ArrowLeftRight,
    FileText,
    Plus,
    Minus,
    RefreshCw,
    Loader2,
    Sparkles,
    Link,
} from 'lucide-react';

type Status = 'idle' | 'loading' | 'snapshot-saved' | 'diff-active' | 'error';

interface Toast {
    message: string;
    type: 'success' | 'error' | 'info';
    id: number;
}

/* ── palette ────────────────────────────────────────────────────── */
const P = {
    pink: '#ffc1cf',
    green: '#e8ffb7',
    mauve: '#e2a0ff',
    cyan: '#c4f5fc',
    mint: '#b7ffd8',
    pinkDark: '#c45a72',
    greenDark: '#5a8c1a',
    mauveDark: '#8b3fbf',
    cyanDark: '#2a8a9e',
    mintDark: '#2d8f5a',
    white: '#ffffff',
    bg: '#f8f8fa',
    text: '#2d2d3a',
    textSoft: '#7b7b90',
    border: '#eaeaef',
    borderHover: '#d0d0da',
} as const;

/* ── utilities extracted outside the component ──────────────────── */
const fmt = (ts: number) => new Date(ts).toLocaleString();

let _toastCounter = 0;
function nextToastId(): number {
    return ++_toastCounter;
}

function isValidUrl(url: string): boolean {
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

const ToastIcon = ({ type }: { type: Toast['type'] }) => {
    if (type === 'success') return <Check size={14} />;
    if (type === 'error') return <AlertCircle size={14} />;
    return <Info size={14} />;
};

const toastThemes: Record<Toast['type'], { bg: string; color: string; border: string }> = {
    success: { bg: `${P.mint}e6`, color: P.mintDark, border: P.mint },
    error: { bg: `${P.pink}e6`, color: P.pinkDark, border: P.pink },
    info: { bg: `${P.cyan}e6`, color: P.cyanDark, border: P.cyan },
};

const disabledStyle: CSSProperties = { opacity: 0.45, cursor: 'not-allowed', pointerEvents: 'none' };

function methodColor(method: string) {
    switch (method) {
        case 'get': return { bg: P.cyan, color: P.cyanDark };
        case 'post': return { bg: P.mint, color: P.mintDark };
        case 'put': return { bg: P.green, color: P.greenDark };
        case 'delete': return { bg: P.pink, color: P.pinkDark };
        case 'patch': return { bg: P.mauve, color: P.mauveDark };
        default: return { bg: P.bg, color: P.text };
    }
}

/* ── design tokens ───────────────────────────────────────────── */
const font = '"DM Sans", "Nunito", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const monoFont = '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, monospace';
const radius = 14;
const transition = 'all 0.25s cubic-bezier(.4,0,.2,1)';

/* ── font preloading ─────────────────────────────────────────── */
const FONT_URL = 'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,500;0,9..40,700;0,9..40,800&family=JetBrains+Mono:wght@400;600&display=swap';
let _fontsInjected = false;
function injectFontLink() {
    if (_fontsInjected) return;
    _fontsInjected = true;
    if (document.querySelector(`link[href="${FONT_URL}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_URL;
    document.head.appendChild(link);
}

/* ── styles (outside component — created once) ────────────────── */
const S: Record<string, CSSProperties> = {
    fab: {
        width: 52,
        height: 52,
        borderRadius: '50%',
        background: `linear-gradient(135deg, ${P.mauve} 0%, ${P.pink} 50%, ${P.cyan} 100%)`,
        border: `2.5px solid ${P.white}`,
        boxShadow: '0 4px 20px rgba(226,160,255,0.35), 0 2px 6px rgba(0,0,0,0.08)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition,
        position: 'relative',
    },
    fabBadge: {
        position: 'absolute',
        top: -4,
        right: -4,
        minWidth: 18,
        height: 18,
        borderRadius: '50%',
        background: P.mintDark,
        color: P.white,
        fontSize: 10,
        fontWeight: 700,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: font,
        border: `2px solid ${P.white}`,
    },
    panel: {
        background: P.white,
        borderRadius: radius,
        boxShadow: '0 12px 48px rgba(0,0,0,0.10), 0 4px 12px rgba(0,0,0,0.05)',
        border: `1px solid ${P.border}`,
        width: 360,
        overflow: 'hidden',
        transition,
    },
    header: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '14px 18px',
        background: P.white,
        borderBottom: `1px solid ${P.border}`,
        cursor: 'pointer',
        userSelect: 'none',
    },
    headerLeft: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
    },
    headerLogo: {
        width: 30,
        height: 30,
        borderRadius: 8,
        background: `linear-gradient(135deg, ${P.mauve} 0%, ${P.pink} 100%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    headerTitle: {
        fontFamily: font,
        fontWeight: 700,
        fontSize: 15,
        color: P.text,
        letterSpacing: '-0.3px',
    },
    statusPill: {
        fontSize: 10,
        fontWeight: 700,
        padding: '3px 8px',
        borderRadius: 20,
        fontFamily: font,
        letterSpacing: '0.3px',
        textTransform: 'uppercase' as const,
    },
    headerChevron: {
        color: P.textSoft,
        transition,
        flexShrink: 0,
    },
    body: {
        padding: '16px 18px',
    },
    inputLabel: {
        display: 'block',
        fontSize: 11,
        fontWeight: 600,
        color: P.textSoft,
        marginBottom: 6,
        fontFamily: font,
        letterSpacing: '0.3px',
        textTransform: 'uppercase' as const,
    },
    urlInputWrap: {
        position: 'relative',
        marginBottom: 12,
    },
    urlInput: {
        width: '100%',
        padding: '10px 12px 10px 34px',
        border: `1.5px solid ${P.border}`,
        borderRadius: 10,
        fontSize: 12,
        fontFamily: monoFont,
        boxSizing: 'border-box',
        outline: 'none',
        color: P.text,
        background: P.bg,
        transition,
    },
    urlIcon: {
        position: 'absolute',
        left: 10,
        top: '50%',
        transform: 'translateY(-50%)',
        color: P.textSoft,
        pointerEvents: 'none',
    },
    detected: {
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        fontSize: 10,
        color: P.mintDark,
        fontWeight: 600,
        marginTop: -6,
        marginBottom: 8,
        fontFamily: font,
    },
    snapInfo: {
        padding: '10px 14px',
        borderRadius: 10,
        fontSize: 11,
        marginBottom: 12,
        background: `linear-gradient(135deg, ${P.cyan}40 0%, ${P.mint}30 100%)`,
        border: `1px solid ${P.cyan}`,
        color: P.cyanDark,
        fontFamily: font,
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
    },
    labelInput: {
        width: '100%',
        padding: '8px 12px',
        border: `1.5px solid ${P.border}`,
        borderRadius: 10,
        fontSize: 11,
        boxSizing: 'border-box',
        outline: 'none',
        marginBottom: 12,
        color: P.text,
        background: P.bg,
        fontFamily: font,
        transition,
    },
    btnRow: {
        display: 'flex',
        gap: 8,
        marginBottom: 14,
    },
    btn: {
        flex: 1,
        padding: '10px 14px',
        border: 'none',
        borderRadius: 10,
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        transition,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        fontFamily: font,
        letterSpacing: '-0.1px',
    },
    btnSnapshot: {
        background: P.mint,
        color: P.mintDark,
    },
    btnCompare: {
        background: P.mauve,
        color: P.mauveDark,
    },
    btnHistory: {
        flex: 'none',
        padding: '10px 12px',
        background: P.cyan,
        color: P.cyanDark,
    },
    statsRow: {
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gap: 8,
        marginBottom: 14,
    },
    statCard: {
        padding: '10px 8px',
        borderRadius: 10,
        textAlign: 'center',
        fontFamily: font,
    },
    statNumber: {
        fontSize: 18,
        fontWeight: 800,
        lineHeight: 1,
    },
    statLabel: {
        fontSize: 9,
        fontWeight: 600,
        textTransform: 'uppercase' as const,
        letterSpacing: '0.5px',
        marginTop: 3,
    },
    sectionToggle: {
        cursor: 'pointer',
        padding: '10px 14px',
        fontSize: 12,
        fontWeight: 700,
        background: P.bg,
        border: 'none',
        width: '100%',
        textAlign: 'left',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        color: P.text,
        fontFamily: font,
        borderBottom: `1px solid ${P.border}`,
    },
    scrollPanel: {
        maxHeight: 200,
        overflowY: 'auto',
        border: `1px solid ${P.border}`,
        borderRadius: 10,
        marginTop: 8,
    },
    changeItem: {
        padding: '8px 14px',
        borderBottom: `1px solid ${P.border}`,
        fontSize: 11,
        fontFamily: font,
    },
    removedItem: {
        padding: '8px 14px',
        borderBottom: `1px solid ${P.pink}80`,
        fontSize: 11,
        fontFamily: monoFont,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        background: `${P.pink}20`,
    },
    toast: {
        padding: '12px 16px',
        borderRadius: 10,
        marginBottom: 8,
        fontSize: 12,
        fontWeight: 600,
        boxShadow: '0 6px 20px rgba(0,0,0,0.08)',
        maxWidth: 340,
        fontFamily: font,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
    },
    historyItem: {
        padding: '10px 14px',
        borderBottom: `1px solid ${P.border}`,
        fontSize: 11,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        cursor: 'pointer',
        transition,
        fontFamily: font,
    },
    historyMeta: {
        flex: 1,
        minWidth: 0,
    },
    historyLabel: {
        fontWeight: 700,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        color: P.text,
        fontSize: 12,
    },
    historyTime: {
        fontSize: 10,
        color: P.textSoft,
        marginTop: 1,
    },
    historyActions: {
        display: 'flex',
        gap: 4,
        flexShrink: 0,
    },
    smallBtn: {
        padding: '4px 8px',
        border: 'none',
        borderRadius: 6,
        fontSize: 10,
        fontWeight: 700,
        cursor: 'pointer',
        transition,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        fontFamily: font,
    },
    footer: {
        display: 'flex',
        gap: 8,
        marginTop: 14,
        paddingTop: 14,
        borderTop: `1px solid ${P.border}`,
    },
    footerBtn: {
        flex: 1,
        padding: '9px 12px',
        border: `1.5px solid ${P.border}`,
        borderRadius: 10,
        fontSize: 11,
        fontWeight: 700,
        cursor: 'pointer',
        transition,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        background: P.white,
        fontFamily: font,
    },
};

/* ── component ────────────────────────────────────────────────── */
export function SwaggerDiffToolbar() {
    const [status, setStatus] = useState<Status>('idle');
    const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
    const [diffResult, setDiffResult] = useState<DiffResult | null>(null);
    const [swaggerUrl, setSwaggerUrl] = useState('');
    const [detectedUrl, setDetectedUrl] = useState('');
    const [isCollapsed, setIsCollapsed] = useState(true);
    const [showRemoved, setShowRemoved] = useState(false);
    const [showChanges, setShowChanges] = useState(false);
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [isDetecting, setIsDetecting] = useState(true);
    const [showHistory, setShowHistory] = useState(false);
    const [history, setHistory] = useState<Snapshot[]>([]);
    const [compareFrom, setCompareFrom] = useState<string | null>(null);
    const [snapshotLabel, setSnapshotLabel] = useState('');
    const panelRef = useRef<HTMLDivElement>(null);
    const toastTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

    /* ── helpers ─────────────────────────────────────────────── */
    const addToast = useCallback(
        (message: string, type: Toast['type'] = 'info') => {
            const id = nextToastId();
            setToasts(prev => [...prev, { message, type, id }]);
            const timer = setTimeout(() => {
                setToasts(prev => prev.filter(t => t.id !== id));
                toastTimers.current.delete(timer);
            }, 4000);
            toastTimers.current.add(timer);
        },
        [],
    );

    /* ── cleanup toast timers on unmount ─────────────────────── */
    useEffect(() => {
        const timers = toastTimers.current;
        return () => {
            timers.forEach(t => clearTimeout(t));
        };
    }, []);

    /* ── inject font stylesheet on mount (non-blocking <link>) ─ */
    useEffect(() => {
        injectFontLink();
    }, []);

    /* ── on mount ────────────────────────────────────────────── */
    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const url = await detectSwaggerJsonUrl();
                if (!cancelled && url) {
                    setDetectedUrl(url);
                    setSwaggerUrl(url);
                }
            } catch {
                /* ignore */
            } finally {
                if (!cancelled) setIsDetecting(false);
            }

            if (cancelled) return;

            const existing = await loadSnapshot();
            if (!cancelled && existing) {
                setSnapshot(existing);
                setStatus('snapshot-saved');
            }

            if (cancelled) return;

            const hist = await loadHistory();
            if (!cancelled) setHistory(hist);
        })();

        return () => { cancelled = true; };
    }, []);

    /* ── actions ─────────────────────────────────────────────── */
    const handleTakeSnapshot = async () => {
        const url = swaggerUrl.trim();
        if (!url) {
            addToast('Enter a Swagger JSON URL first', 'error');
            return;
        }
        if (!isValidUrl(url)) {
            addToast('Please enter a valid HTTP(S) URL', 'error');
            return;
        }

        setStatus('loading');
        try {
            const data = await fetchSwaggerJson(url);
            const label = snapshotLabel.trim() || undefined;
            const snap = await saveSnapshot(url, data, label);
            setSnapshot(snap);
            setSnapshotLabel('');
            setStatus('snapshot-saved');

            const hist = await loadHistory();
            setHistory(hist);

            const routeCount = countRoutes(data);
            addToast(`Snapshot saved — ${routeCount} routes captured`, 'success');
        } catch (e: unknown) {
            setStatus('error');
            addToast(`${(e as Error).message}`, 'error');
        }
    };

    const handleCompare = async () => {
        if (!snapshot) {
            addToast('Take a snapshot first', 'error');
            return;
        }
        const url = swaggerUrl.trim() || snapshot.url;
        if (!url) {
            addToast('Enter a Swagger JSON URL', 'error');
            return;
        }
        if (!isValidUrl(url)) {
            addToast('Please enter a valid HTTP(S) URL', 'error');
            return;
        }

        setStatus('loading');
        try {
            const currentData = await fetchSwaggerJson(url);
            const diff = computeDiff(snapshot.data, currentData);
            setDiffResult(diff);
            setStatus('diff-active');
            applyHighlights(diff);

            const total =
                diff.addedRoutes.length +
                diff.removedRoutes.length +
                diff.modifiedRoutes.length;

            if (total === 0) {
                addToast('No changes detected', 'info');
            } else {
                addToast(
                    `${diff.addedRoutes.length} added · ${diff.modifiedRoutes.length} changed · ${diff.removedRoutes.length} removed`,
                    'success'
                );
            }
        } catch (e: unknown) {
            setStatus('error');
            addToast(`${(e as Error).message}`, 'error');
        }
    };

    const handleClear = async () => {
        clearHighlights();
        await clearSnapshot();
        setSnapshot(null);
        setDiffResult(null);
        setHistory([]);
        setCompareFrom(null);
        setStatus('idle');
        setShowChanges(false);
        setShowRemoved(false);
        setShowHistory(false);
        addToast('Everything cleared', 'info');
    };

    const handleClearHighlightsOnly = () => {
        clearHighlights();
        setDiffResult(null);
        setShowChanges(false);
        setShowRemoved(false);
        setStatus(snapshot ? 'snapshot-saved' : 'idle');
        addToast('Highlights cleared', 'info');
    };

    const handleDeleteSnapshot = async (id: string) => {
        await deleteSnapshotById(id);
        const hist = await loadHistory();
        setHistory(hist);
        if (snapshot?.id === id) {
            const latest = hist[0] || null;
            setSnapshot(latest);
            setStatus(latest ? 'snapshot-saved' : 'idle');
        }
        if (compareFrom === id) setCompareFrom(null);
        addToast('Snapshot deleted', 'info');
    };

    const handleCompareHistory = (oldSnap: Snapshot, newSnap: Snapshot) => {
        clearHighlights();
        const diff = computeDiff(oldSnap.data, newSnap.data);
        setDiffResult(diff);
        setStatus('diff-active');
        applyHighlights(diff);
        setShowHistory(false);
        setCompareFrom(null);

        const total =
            diff.addedRoutes.length +
            diff.removedRoutes.length +
            diff.modifiedRoutes.length;

        if (total === 0) {
            addToast('No changes between snapshots', 'info');
        } else {
            addToast(
                `${diff.addedRoutes.length} added · ${diff.modifiedRoutes.length} changed · ${diff.removedRoutes.length} removed`,
                'success'
            );
        }
    };

    const handleHistoryCompareClick = (snap: Snapshot) => {
        if (!compareFrom) {
            setCompareFrom(snap.id);
            addToast('Select a second snapshot to compare', 'info');
        } else {
            if (compareFrom === snap.id) {
                addToast('Select a different snapshot to compare', 'error');
                return;
            }
            const oldSnap = history.find(h => h.id === compareFrom);
            if (oldSnap) {
                if (oldSnap.timestamp <= snap.timestamp) {
                    handleCompareHistory(oldSnap, snap);
                } else {
                    handleCompareHistory(snap, oldSnap);
                }
            }
        }
    };

    const isLoading = status === 'loading';

    /* ── render ───────────────────────────────────────────────── */
    return (
        <>
            {/* ── animations ─── */}
            <style>{`
                @keyframes _swd_spin { to { transform: rotate(360deg); } }
                @keyframes _swd_slideUp {
                    from { transform: translateY(12px); opacity: 0; }
                    to   { transform: translateY(0);    opacity: 1; }
                }
                @keyframes _swd_fadeIn {
                    from { opacity: 0; transform: scale(0.92); }
                    to   { opacity: 1; transform: scale(1); }
                }
                @keyframes _swd_fabPulse {
                    0%, 100% { box-shadow: 0 4px 20px rgba(226,160,255,0.35), 0 2px 6px rgba(0,0,0,0.08); }
                    50% { box-shadow: 0 4px 28px rgba(226,160,255,0.55), 0 2px 8px rgba(0,0,0,0.12); }
                }

                ._swd_scrollbar::-webkit-scrollbar { width: 5px; }
                ._swd_scrollbar::-webkit-scrollbar-track { background: transparent; }
                ._swd_scrollbar::-webkit-scrollbar-thumb { background: ${P.border}; border-radius: 10px; }
                ._swd_scrollbar::-webkit-scrollbar-thumb:hover { background: ${P.borderHover}; }

                ._swd_input:focus { border-color: ${P.mauve} !important; background: ${P.white} !important; box-shadow: 0 0 0 3px ${P.mauve}20 !important; }
                ._swd_btn:hover { filter: brightness(0.94); transform: translateY(-1px); }
                ._swd_btn:active { transform: translateY(0); filter: brightness(0.9); }
                ._swd_fab:hover { transform: scale(1.1) !important; }
                ._swd_fab:active { transform: scale(0.95) !important; }
                ._swd_histItem:hover { background: ${P.bg} !important; }
                ._swd_footerBtn:hover { border-color: ${P.borderHover} !important; background: ${P.bg} !important; }
            `}</style>

            {/* ── toasts ─── */}
            <div style={{
                position: 'fixed',
                bottom: isCollapsed ? 80 : 'auto',
                top: isCollapsed ? 'auto' : 16,
                right: 20,
                zIndex: 100000,
            }}>
                {toasts.map(t => (
                    <div
                        key={t.id}
                        style={{
                            ...S.toast,
                            background: toastThemes[t.type].bg,
                            color: toastThemes[t.type].color,
                            border: `1.5px solid ${toastThemes[t.type].border}`,
                            animation: '_swd_slideUp 0.3s cubic-bezier(.4,0,.2,1)',
                        }}
                    >
                        <ToastIcon type={t.type} />
                        {t.message}
                    </div>
                ))}
            </div>

            {/* ── container ─── */}
            <div style={{
                position: 'fixed',
                bottom: 20,
                right: 20,
                zIndex: 99999,
                fontFamily: font,
                fontSize: 13,
                lineHeight: '1.45',
                color: P.text,
            }}>

                {/* ── collapsed: FAB circle ─── */}
                {isCollapsed && (
                    <div
                        className="_swd_fab"
                        style={{
                            ...S.fab,
                            animation: status === 'diff-active'
                                ? '_swd_fabPulse 2s ease-in-out infinite'
                                : '_swd_fadeIn 0.25s ease',
                        }}
                        onClick={() => setIsCollapsed(false)}
                        title="Open Swagger Diff"
                    >
                        <GitCompareArrows size={22} color={P.white} strokeWidth={2.5} />
                        {status === 'diff-active' && diffResult && (
                            <div style={S.fabBadge}>
                                {diffResult.addedRoutes.length +
                                    diffResult.modifiedRoutes.length +
                                    diffResult.removedRoutes.length}
                            </div>
                        )}
                        {status === 'snapshot-saved' && !diffResult && (
                            <div style={{ ...S.fabBadge, background: P.cyanDark }}>
                                <Camera size={9} />
                            </div>
                        )}
                    </div>
                )}

                {/* ── expanded: panel ─── */}
                {!isCollapsed && (
                    <div
                        ref={panelRef}
                        style={{
                            ...S.panel,
                            animation: '_swd_fadeIn 0.25s cubic-bezier(.4,0,.2,1)',
                        }}
                    >
                        {/* ── header ─── */}
                        <div style={S.header} onClick={() => setIsCollapsed(true)}>
                            <div style={S.headerLeft}>
                                <div style={S.headerLogo}>
                                    <GitCompareArrows size={16} color={P.white} strokeWidth={2.5} />
                                </div>
                                <span style={S.headerTitle}>Swagger Diff</span>
                                {status === 'diff-active' && (
                                    <span style={{
                                        ...S.statusPill,
                                        background: `${P.mauve}40`,
                                        color: P.mauveDark,
                                    }}>
                                        <Sparkles size={9} style={{ marginRight: 2, verticalAlign: 'middle' }} />
                                        {' '}Diff
                                    </span>
                                )}
                                {status === 'snapshot-saved' && !diffResult && (
                                    <span style={{
                                        ...S.statusPill,
                                        background: `${P.mint}60`,
                                        color: P.mintDark,
                                    }}>
                                        Snap
                                    </span>
                                )}
                            </div>
                            <ChevronDown size={18} style={S.headerChevron} />
                        </div>

                        {/* ── body ─── */}
                        <div style={S.body}>
                            {/* URL input */}
                            <label style={S.inputLabel}>Swagger JSON URL</label>
                            <div style={S.urlInputWrap as CSSProperties}>
                                <div style={S.urlIcon as CSSProperties}>
                                    <Link size={13} />
                                </div>
                                <input
                                    className="_swd_input"
                                    type="text"
                                    value={swaggerUrl}
                                    onChange={e => setSwaggerUrl(e.target.value)}
                                    placeholder={isDetecting ? 'Detecting…' : 'https://api.example.com/swagger.json'}
                                    style={S.urlInput}
                                />
                            </div>
                            {detectedUrl && swaggerUrl === detectedUrl && (
                                <div style={S.detected}>
                                    <Check size={11} />
                                    Auto-detected
                                </div>
                            )}

                            {/* snapshot info */}
                            {snapshot && (
                                <div style={S.snapInfo}>
                                    <Camera size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: 12 }}>
                                            {fmt(snapshot.timestamp)}
                                        </div>
                                        <div style={{
                                            fontSize: 10,
                                            opacity: 0.75,
                                            marginTop: 2,
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                            maxWidth: 260,
                                        }}>
                                            {snapshot.url}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* label input */}
                            <input
                                className="_swd_input"
                                type="text"
                                value={snapshotLabel}
                                onChange={e => setSnapshotLabel(e.target.value)}
                                placeholder="Snapshot label (optional)"
                                style={S.labelInput}
                            />

                            {/* action buttons */}
                            <div style={S.btnRow}>
                                <button
                                    className="_swd_btn"
                                    onClick={handleTakeSnapshot}
                                    disabled={isLoading}
                                    style={{
                                        ...S.btn,
                                        ...S.btnSnapshot,
                                        ...(isLoading ? disabledStyle : {}),
                                    }}
                                    title="Take snapshot of current API"
                                >
                                    {isLoading ? (
                                        <Loader2
                                            size={14}
                                            style={{ animation: '_swd_spin 0.8s linear infinite' }}
                                        />
                                    ) : (
                                        <Camera size={14} />
                                    )}
                                    Snapshot
                                </button>
                                <button
                                    className="_swd_btn"
                                    onClick={handleCompare}
                                    disabled={isLoading || !snapshot}
                                    style={{
                                        ...S.btn,
                                        ...S.btnCompare,
                                        ...(isLoading || !snapshot ? disabledStyle : {}),
                                    }}
                                    title="Compare with saved snapshot"
                                >
                                    <GitCompareArrows size={14} />
                                    Compare
                                </button>
                                <button
                                    className="_swd_btn"
                                    onClick={() => setShowHistory(v => !v)}
                                    disabled={history.length === 0}
                                    style={{
                                        ...S.btn,
                                        ...S.btnHistory,
                                        ...(history.length === 0 ? disabledStyle : {}),
                                    }}
                                    title="Snapshot history"
                                >
                                    <Clock size={14} />
                                    {history.length > 0 && (
                                        <span style={{
                                            background: P.cyanDark,
                                            color: P.white,
                                            borderRadius: 20,
                                            padding: '1px 6px',
                                            fontSize: 10,
                                            fontWeight: 800,
                                        }}>
                                            {history.length}
                                        </span>
                                    )}
                                </button>
                            </div>

                            {/* history panel */}
                            {showHistory && history.length > 0 && (
                                <div
                                    style={{
                                        ...S.scrollPanel,
                                        marginBottom: 14,
                                        maxHeight: 220,
                                        animation: '_swd_slideUp 0.2s ease',
                                    }}
                                    className="_swd_scrollbar"
                                >
                                    <div style={{
                                        padding: '10px 14px',
                                        fontSize: 12,
                                        fontWeight: 700,
                                        background: `${P.mauve}15`,
                                        borderBottom: `1px solid ${P.mauve}30`,
                                        color: P.mauveDark,
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        fontFamily: font,
                                    }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <Clock size={13} />
                                            History ({history.length})
                                        </span>
                                        {compareFrom && (
                                            <button
                                                className="_swd_btn"
                                                onClick={() => {
                                                    setCompareFrom(null);
                                                    addToast('Comparison cancelled', 'info');
                                                }}
                                                style={{
                                                    ...S.smallBtn,
                                                    background: P.pink,
                                                    color: P.pinkDark,
                                                    padding: '3px 7px',
                                                    fontSize: 9,
                                                }}
                                            >
                                                <X size={10} /> Cancel
                                            </button>
                                        )}
                                    </div>
                                    {compareFrom && (
                                        <div style={{
                                            padding: '6px 14px',
                                            fontSize: 10,
                                            background: `${P.cyan}30`,
                                            color: P.cyanDark,
                                            borderBottom: `1px solid ${P.cyan}60`,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            fontFamily: font,
                                            fontWeight: 600,
                                        }}>
                                            <ArrowLeftRight size={11} />
                                            Select second snapshot to compare
                                        </div>
                                    )}
                                    {history.map(snap => {
                                        const isSelected = compareFrom === snap.id;
                                        const isCurrent = snapshot?.id === snap.id;
                                        return (
                                            <div
                                                key={snap.id}
                                                className="_swd_histItem"
                                                style={{
                                                    ...S.historyItem,
                                                    background: isSelected
                                                        ? `${P.cyan}25`
                                                        : isCurrent
                                                            ? `${P.mint}15`
                                                            : P.white,
                                                    borderLeft: isSelected
                                                        ? `3px solid ${P.cyanDark}`
                                                        : isCurrent
                                                            ? `3px solid ${P.mintDark}`
                                                            : '3px solid transparent',
                                                }}
                                            >
                                                <div style={S.historyMeta}>
                                                    <div style={S.historyLabel as CSSProperties}>
                                                        {isCurrent && (
                                                            <span style={{
                                                                fontSize: 9,
                                                                background: P.mint,
                                                                color: P.mintDark,
                                                                padding: '2px 6px',
                                                                borderRadius: 20,
                                                                marginRight: 5,
                                                                fontWeight: 800,
                                                            }}>
                                                                LATEST
                                                            </span>
                                                        )}
                                                        {snap.label}
                                                    </div>
                                                    <div style={S.historyTime as CSSProperties}>
                                                        {fmt(snap.timestamp)}
                                                    </div>
                                                </div>
                                                <div style={S.historyActions}>
                                                    <button
                                                        className="_swd_btn"
                                                        onClick={() => handleHistoryCompareClick(snap)}
                                                        style={{
                                                            ...S.smallBtn,
                                                            background: isSelected ? P.cyanDark : P.cyan,
                                                            color: isSelected ? P.white : P.cyanDark,
                                                        }}
                                                        title={
                                                            compareFrom
                                                                ? 'Compare with this'
                                                                : 'Select to compare'
                                                        }
                                                    >
                                                        {isSelected ? <Check size={11} /> : <ArrowLeftRight size={11} />}
                                                    </button>
                                                    <button
                                                        className="_swd_btn"
                                                        onClick={() => handleDeleteSnapshot(snap.id)}
                                                        style={{
                                                            ...S.smallBtn,
                                                            background: P.pink,
                                                            color: P.pinkDark,
                                                        }}
                                                        title="Delete snapshot"
                                                    >
                                                        <Trash2 size={11} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* diff stats */}
                            {diffResult && (
                                <>
                                    <div style={S.statsRow}>
                                        <div style={{
                                            ...S.statCard,
                                            background: `${P.mint}60`,
                                            color: P.mintDark,
                                        }}>
                                            <div style={S.statNumber}>
                                                <Plus size={13} style={{ verticalAlign: 'middle' }} />
                                                {diffResult.addedRoutes.length}
                                            </div>
                                            <div style={S.statLabel}>Added</div>
                                        </div>
                                        <div style={{
                                            ...S.statCard,
                                            background: `${P.mauve}35`,
                                            color: P.mauveDark,
                                        }}>
                                            <div style={S.statNumber}>
                                                <RefreshCw size={12} style={{ verticalAlign: 'middle' }} />
                                                {' '}{diffResult.modifiedRoutes.length}
                                            </div>
                                            <div style={S.statLabel}>Changed</div>
                                        </div>
                                        <div style={{
                                            ...S.statCard,
                                            background: `${P.pink}50`,
                                            color: P.pinkDark,
                                        }}>
                                            <div style={S.statNumber}>
                                                <Minus size={13} style={{ verticalAlign: 'middle' }} />
                                                {diffResult.removedRoutes.length}
                                            </div>
                                            <div style={S.statLabel}>Removed</div>
                                        </div>
                                    </div>

                                    {/* changed routes */}
                                    {diffResult.modifiedRoutes.length > 0 && (
                                        <div style={S.scrollPanel} className="_swd_scrollbar">
                                            <button
                                                style={S.sectionToggle as CSSProperties}
                                                onClick={() => setShowChanges(v => !v)}
                                            >
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                    <FileText size={13} />
                                                    Changed Routes ({diffResult.modifiedRoutes.length})
                                                </span>
                                                {showChanges ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                            </button>
                                            {showChanges &&
                                                diffResult.modifiedRoutes.map((route, i) => (
                                                    <div key={i} style={S.changeItem}>
                                                        <div style={{
                                                            fontWeight: 700,
                                                            fontFamily: monoFont,
                                                            fontSize: 11,
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: 6,
                                                            flexWrap: 'wrap',
                                                        }}>
                                                            <span style={{
                                                                textTransform: 'uppercase',
                                                                fontSize: 9,
                                                                padding: '2px 6px',
                                                                borderRadius: 4,
                                                                fontWeight: 800,
                                                                background: methodColor(route.method).bg,
                                                                color: methodColor(route.method).color,
                                                                fontFamily: font,
                                                                letterSpacing: '0.5px',
                                                            }}>
                                                                {route.method}
                                                            </span>
                                                            <span style={{ wordBreak: 'break-all' }}>
                                                                {route.path}
                                                            </span>
                                                        </div>
                                                        <div style={{ marginTop: 6, color: P.textSoft }}>
                                                            {route.changes.map((c, j) => (
                                                                <div key={j} style={{
                                                                    paddingLeft: 8,
                                                                    paddingTop: 2,
                                                                    paddingBottom: 2,
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: 4,
                                                                }}>
                                                                    <span style={{
                                                                        color: c.action === 'added'
                                                                            ? P.mintDark
                                                                            : c.action === 'removed'
                                                                                ? P.pinkDark
                                                                                : P.mauveDark,
                                                                        fontWeight: 700,
                                                                        fontSize: 12,
                                                                    }}>
                                                                        {c.action === 'added' ? '+' : c.action === 'removed' ? '−' : '~'}
                                                                    </span>
                                                                    <span style={{ fontSize: 11 }}>
                                                                        {c.type}: {c.name}
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                        </div>
                                    )}

                                    {/* removed routes */}
                                    {diffResult.removedRoutes.length > 0 && (
                                        <div
                                            style={{
                                                ...S.scrollPanel,
                                                borderColor: `${P.pink}80`,
                                                marginTop: 8,
                                            }}
                                            className="_swd_scrollbar"
                                        >
                                            <button
                                                style={{
                                                    ...(S.sectionToggle as CSSProperties),
                                                    background: `${P.pink}20`,
                                                }}
                                                onClick={() => setShowRemoved(v => !v)}
                                            >
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: P.pinkDark }}>
                                                    <Trash2 size={13} />
                                                    Removed Routes ({diffResult.removedRoutes.length})
                                                </span>
                                                {showRemoved ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                            </button>
                                            {showRemoved &&
                                                diffResult.removedRoutes.map((route, i) => (
                                                    <div key={i} style={S.removedItem}>
                                                        <span style={{
                                                            textTransform: 'uppercase',
                                                            fontSize: 9,
                                                            padding: '2px 6px',
                                                            borderRadius: 4,
                                                            fontWeight: 800,
                                                            background: P.pink,
                                                            color: P.pinkDark,
                                                            fontFamily: font,
                                                            letterSpacing: '0.5px',
                                                        }}>
                                                            {route.method}
                                                        </span>
                                                        <span style={{
                                                            fontFamily: monoFont,
                                                            fontSize: 11,
                                                            wordBreak: 'break-all',
                                                        }}>
                                                            {route.path}
                                                        </span>
                                                    </div>
                                                ))}
                                        </div>
                                    )}
                                </>
                            )}

                            {/* footer */}
                            {(diffResult || snapshot) && (
                                <div style={S.footer}>
                                    {diffResult && (
                                        <button
                                            className="_swd_footerBtn"
                                            onClick={handleClearHighlightsOnly}
                                            style={{ ...S.footerBtn, color: P.textSoft }}
                                        >
                                            <Eraser size={13} />
                                            Clear Highlights
                                        </button>
                                    )}
                                    {snapshot && (
                                        <button
                                            className="_swd_footerBtn"
                                            onClick={handleClear}
                                            style={{
                                                ...S.footerBtn,
                                                color: P.pinkDark,
                                                borderColor: `${P.pink}80`,
                                            }}
                                        >
                                            <Trash2 size={13} />
                                            Reset All
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
