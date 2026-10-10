import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/* ────────────────────────────────────────────────────────────────────────────
   Tokeniseur JSON inline — clés / strings / nums / bools / null / séparateurs.
   ──────────────────────────────────────────────────────────────────────────── */

type Token =
    | { type: 'key' | 'str' | 'num' | 'bool' | 'null' | 'punct'; value: string }
    | { type: 'text'; value: string };

const JSON_TOKEN_RE =
    /("(?:\\.|[^"\\])*")(\s*:)?|\btrue\b|\bfalse\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?|[{}[\],]/g;

function tokenize(input: string): Token[] {
    const out: Token[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    JSON_TOKEN_RE.lastIndex = 0;
    while ((m = JSON_TOKEN_RE.exec(input))) {
        if (m.index > last) out.push({ type: 'text', value: input.slice(last, m.index) });
        const tok = m[0];
        if (m[1] && m[2]) {
            out.push({ type: 'key', value: m[1] });
            out.push({ type: 'punct', value: m[2] });
        } else if (m[1]) {
            out.push({ type: 'str', value: m[1] });
        } else if (tok === 'true' || tok === 'false') {
            out.push({ type: 'bool', value: tok });
        } else if (tok === 'null') {
            out.push({ type: 'null', value: tok });
        } else if (/^-?\d/.test(tok)) {
            out.push({ type: 'num', value: tok });
        } else {
            out.push({ type: 'punct', value: tok });
        }
        last = m.index + tok.length;
    }
    if (last < input.length) out.push({ type: 'text', value: input.slice(last) });
    return out;
}

const CLASS_FOR: Record<Token['type'], string> = {
    key: 'st-key',
    str: 'st-str',
    num: 'st-num',
    bool: 'st-bool',
    null: 'st-null',
    punct: 'st-sep',
    text: '',
};

export function ColorizedJson({ value }: { value: string }) {
    const tokens = tokenize(value);
    return (
        <>
            {tokens.map((t, i) =>
                t.type === 'text'
                    ? <Fragment key={i}>{t.value}</Fragment>
                    : <span key={i} className={CLASS_FOR[t.type]}>{t.value}</span>
            )}
        </>
    );
}

/* Tronque les longues strings pour garder la console lisible. */
export function truncateStrings(value: unknown, max = 320): unknown {
    if (typeof value === 'string') {
        return value.length > max ? value.slice(0, max) + '…' : value;
    }
    if (Array.isArray(value)) {
        return value.length > 12
            ? [...value.slice(0, 12).map(v => truncateStrings(v, max)), `…(${value.length - 12} more)`]
            : value.map(v => truncateStrings(v, max));
    }
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value)) {
            out[k] = truncateStrings(v, max);
        }
        return out;
    }
    return value;
}

function pad(_s: string, n: number) {
    return '─'.repeat(Math.max(0, n));
}

/* ────────────────────────────────────────────────────────────────────────────
   Blocs publics
   ──────────────────────────────────────────────────────────────────────────── */

interface RequestBlockProps {
    method?: 'GET' | 'POST' | 'DELETE' | 'PUT';
    endpoint: string;            // ex '/v1/scrape'
    timestamp: string;
    payload: unknown;            // sérialisé en JSON pretty
}

export function ToolRequestBlock({
    method = 'POST',
    endpoint,
    timestamp,
    payload,
}: RequestBlockProps) {
    const body = JSON.stringify(truncateStrings(payload), null, 2);
    const left = `${method} ${endpoint}`;
    const trail = pad('', Math.max(0, 60 - left.length - timestamp.length));
    return (
        <pre className="st-block st-block-req">
            <span className="st-com">// requête</span>{'\n'}
            <span className="st-box">{`┌─ ${left} ${trail}─ `}</span>
            <span className="st-warn">{timestamp}</span>
            <span className="st-box">{' ─┐'}</span>{'\n'}
            {body.split('\n').map((line, i) => (
                <Fragment key={i}>
                    <span className="st-box">│ </span>
                    <ColorizedJson value={line} />
                    {'\n'}
                </Fragment>
            ))}
            <span className="st-box">{'└' + '─'.repeat(78) + '┘'}</span>
        </pre>
    );
}

interface ResponseBlockProps {
    data: unknown;
    latencyMs: number;
    status?: number;             // ex 200, 201
    cost?: string;               // ex '0.0005€'
    extraFooter?: string;        // ex 'crédits 487.32€', 'cache miss'
    /** ReactNode optionnel rendu DANS la box au lieu du JSON pretty.
     *  Utile pour Brand (palette visuelle), Map (liste URLs cliquables), etc. */
    customBody?: ReactNode;
}

export function ToolResponseBlock({
    data,
    latencyMs,
    status = 200,
    cost,
    extraFooter,
    customBody,
}: ResponseBlockProps) {
    const right = `${status} OK · ${latencyMs} ms`;
    const trail = pad('', Math.max(0, 60 - right.length));
    const footerParts = [
        cost && `coût ${cost}`,
        extraFooter,
    ].filter(Boolean);
    const footerText = footerParts.length > 0 ? footerParts.join(' · ') : '';
    const footer = footerText
        ? `└─ ${footerText} ${pad('', Math.max(0, 78 - footerText.length - 3))}┘`
        : '└' + '─'.repeat(78) + '┘';

    return (
        <pre className="st-block st-block-res">
            <span className="st-com">// réponse</span>{'\n'}
            <span className="st-box">{`┌─ réponse ${trail}─ `}</span>
            <span className="st-ok">{right}</span>
            <span className="st-box">{' ─┐'}</span>{'\n'}
            {customBody != null ? (
                <>
                    <span className="st-box">│{'\n'}</span>
                    <div style={{ paddingLeft: '0.6em', whiteSpace: 'normal' }}>
                        {customBody}
                    </div>
                    {'\n'}
                    <span className="st-box">│{'\n'}</span>
                </>
            ) : (
                JSON.stringify(truncateStrings(data), null, 2).split('\n').map((line, i) => (
                    <Fragment key={i}>
                        <span className="st-box">│ </span>
                        <ColorizedJson value={line} />
                        {'\n'}
                    </Fragment>
                ))
            )}
            <span className="st-box">{footer}</span>
        </pre>
    );
}

interface ErrorBlockProps {
    message: string;
    timestamp: string;
}

export function ToolErrorBlock({ message, timestamp }: ErrorBlockProps) {
    const { t } = useTranslation();
    return (
        <pre className="st-block st-block-err">
            <span className="st-com">// erreur</span>{'\n'}
            <span className="st-err">{`┌─ ${t('tool_terminal.error', 'échec d\'exécution')} `}</span>
            <span className="st-err">{'─'.repeat(40)}</span>
            <span className="st-warn">{' ' + timestamp + ' '}</span>
            <span className="st-err">{'─┐'}</span>{'\n'}
            <span className="st-err">│ </span>
            <span className="st-fg-ink">{message}</span>
            {'\n'}
            <span className="st-err">{'└' + '─'.repeat(78) + '┘'}</span>
        </pre>
    );
}

interface ReadyBlockProps {
    command: string;
    /** Texte d'invite affiché sous le pavé ASCII. Si absent, fallback générique. */
    hint?: string;
}

export function ToolReadyBlock({ command, hint }: ReadyBlockProps) {
    const { t } = useTranslation();
    return (
        <div className="st-console-empty">
            <pre className="st-ascii">{`
   ╭──────────────────────────────╮
   │   /v1/${command.padEnd(20)} │
   │   tab pour les flags         │
   │   enter pour exécuter        │
   ╰──────────────────────────────╯
`}</pre>
            <div className="st-ready">{hint ?? t('tool_terminal.ready', 'tape ta commande puis Entrée')}</div>
        </div>
    );
}
