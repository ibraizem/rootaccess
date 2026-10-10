/**
 * AutoTable — wrap les tables markdown du playground.
 *
 * Quand au moins une colonne (hors header) est 100% numérique avec ≥2 lignes,
 * affiche un toggle "Chart / Table" qui switch entre tableau brut et
 * visualisation Recharts.
 *
 * Heuristique chart :
 *   - 1ère col = label
 *   - Toutes les autres cols numériques → graphique
 *   - Si la 1ère col ressemble à un timestamp (année, date, mois) → LineChart
 *   - 1 col numérique          → BarChart simple
 *   - ≥2 cols numériques       → BarChart groupé (multi-series)
 */

import { Children, isValidElement, lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { BarChart3, Table as TableIcon } from 'lucide-react';

// Recharts est lazy-loadé pour :
//   1. SSR-safety : `window.ResizeObserver` n'existe pas côté serveur. Le
//      lazy import retarde l'évaluation au runtime client.
//   2. Bundle splitting : Recharts pèse ≈112 KB gzip et n'est utile que pour
//      le toggle Chart. Visiteurs qui ne switchent jamais ne le téléchargent
//      jamais (vendor-charts chunk).
const AutoTableChart = lazy(() => import('./AutoTableChart'));

// ── Extraction texte récursive depuis ReactNode ──────────────────────

function extractText(node: ReactNode): string {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractText).join('');
    if (isValidElement(node)) {
        const props = node.props as { children?: ReactNode } | null;
        return extractText(props?.children);
    }
    return '';
}

// ── Parse de la structure markdown <table> ───────────────────────────

interface TableData {
    headers: string[];
    rows: string[][];
}

/**
 * Parse les children d'un <table> react-markdown :
 *   <thead><tr><th>...</th>...</tr></thead><tbody><tr><td>...</td>...</tr>...</tbody>
 * en extrayant les textes.
 */
function parseMarkdownTable(children: ReactNode): TableData | null {
    let headers: string[] = [];
    const rows: string[][] = [];

    const visitTr = (tr: ReactNode, isHeader: boolean) => {
        if (!isValidElement(tr)) return;
        const cells: string[] = [];
        Children.forEach((tr.props as { children?: ReactNode } | null)?.children, (cell) => {
            if (!isValidElement(cell)) return;
            cells.push(extractText((cell.props as { children?: ReactNode } | null)?.children).trim());
        });
        if (cells.length === 0) return;
        if (isHeader) headers = cells;
        else rows.push(cells);
    };

    const visitSection = (section: ReactNode, isHeader: boolean) => {
        if (!isValidElement(section)) return;
        Children.forEach((section.props as { children?: ReactNode } | null)?.children, (tr) =>
            visitTr(tr, isHeader)
        );
    };

    Children.forEach(children, (child) => {
        if (!isValidElement(child)) return;
        const type = (child.type as { displayName?: string } | string);
        const tag = typeof type === 'string' ? type : '';
        if (tag === 'thead') visitSection(child, true);
        else if (tag === 'tbody') visitSection(child, false);
        else if (tag === 'tr') visitTr(child, headers.length === 0);
    });

    if (rows.length === 0) return null;
    return { headers, rows };
}

// ── Heuristiques de typage ──────────────────────────────────────────

/**
 * Tente d'extraire une valeur numérique d'une cellule.
 * Gère : "1.25", "70%", "$10.00", "$1.25/M", "0.7s", "120 ms", "1 200", "—".
 * Retourne `null` si rien d'exploitable.
 */
function parseNumeric(cell: string): number | null {
    if (!cell || /^[—\-–]+$/.test(cell.trim())) return null;
    // Trouve la première séquence numérique (entier ou décimal).
    const cleaned = cell.replace(/[\s  ]/g, '');
    const m = cleaned.match(/-?\d+(?:[.,]\d+)?/);
    if (!m) return null;
    const n = parseFloat(m[0].replace(',', '.'));
    return Number.isFinite(n) ? n : null;
}

/**
 * Une colonne est "numérique" si TOUTES ses cellules non-vides ont une
 * valeur numérique extractible. Tolère les cellules vides ("—").
 */
function isNumericColumn(rows: string[][], colIdx: number): boolean {
    let seen = 0;
    for (const r of rows) {
        const v = r[colIdx];
        if (v == null || v.trim() === '') continue;
        if (parseNumeric(v) == null) return false;
        seen++;
    }
    return seen >= 2;
}

/** Détecte si la première colonne est temporelle (année, date, mois). */
function isTemporalColumn(rows: string[][], colIdx: number): boolean {
    let matched = 0;
    for (const r of rows) {
        const v = (r[colIdx] || '').trim();
        if (!v) continue;
        // Année 19xx-20xx, ou date ISO, ou mois textuel.
        if (
            /^(19|20)\d{2}$/.test(v) ||
            /^\d{4}-\d{2}(-\d{2})?$/.test(v) ||
            /^(jan|fév|fev|mar|avr|mai|juin|juil|aoû|aou|sep|oct|nov|déc|dec)/i.test(v)
        ) {
            matched++;
        }
    }
    return matched >= rows.length / 2;
}

// ── Composant principal ─────────────────────────────────────────────

export function AutoTable({ children }: { children?: ReactNode }) {
    const [view, setView] = useState<'table' | 'chart'>('table');

    const parsed = useMemo(() => parseMarkdownTable(children), [children]);

    const chartHint = useMemo(() => {
        if (!parsed) return null;
        const { headers, rows } = parsed;
        if (headers.length < 2 || rows.length < 2) return null;

        // Colonne 0 = label (assumption). Détecte les cols numériques (idx ≥ 1).
        const numericCols: number[] = [];
        for (let c = 1; c < headers.length; c++) {
            if (isNumericColumn(rows, c)) numericCols.push(c);
        }
        if (numericCols.length === 0) return null;

        const temporal = isTemporalColumn(rows, 0);
        const kind: 'line' | 'bar' = temporal ? 'line' : 'bar';

        // Construit le dataset pour Recharts.
        const data = rows.map((r) => {
            const obj: Record<string, string | number | null> = { __label: (r[0] || '').trim() };
            for (const c of numericCols) {
                obj[headers[c] || `col${c}`] = parseNumeric(r[c]);
            }
            return obj;
        });

        return {
            data,
            series: numericCols.map((c) => headers[c] || `col${c}`),
            labelKey: '__label',
            kind,
        };
    }, [parsed]);

    if (!parsed || !chartHint) {
        // Pas de toggle possible — rendu tableau standard.
        return <table>{children}</table>;
    }

    return (
        <div className="ra-autotable">
            <div className="ra-autotable-toolbar">
                <button
                    className={`ra-at-toggle ${view === 'table' ? 'ra-at-on' : ''}`}
                    onClick={() => setView('table')}
                    title="Voir en tableau"
                >
                    <TableIcon size={11} /> Table
                </button>
                <button
                    className={`ra-at-toggle ${view === 'chart' ? 'ra-at-on' : ''}`}
                    onClick={() => setView('chart')}
                    title={`Voir en ${chartHint.kind === 'line' ? 'courbe' : 'barres'}`}
                >
                    <BarChart3 size={11} /> Chart · {chartHint.kind}
                </button>
            </div>

            {view === 'table' ? (
                <table>{children}</table>
            ) : (
                <div className="ra-autotable-chart">
                    <Suspense fallback={<ChartFallback />}>
                        <AutoTableChart chart={chartHint} />
                    </Suspense>
                </div>
            )}
        </div>
    );
}

/** Fallback statique pendant le chargement du chunk Recharts (et en SSR). */
function ChartFallback() {
    return (
        <div
            style={{
                height: 280,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#7a7a85',
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: 11,
                letterSpacing: '0.08em',
            }}
        >
            loading chart…
        </div>
    );
}
