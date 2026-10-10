import { useRef, useEffect, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

interface ToolPromptProps {
    /** Clé i18n racine du tool (ex 'tools.scrape'). Le composant lira
     *  `prompt.tagline` et `prompt.placeholder` dessous. */
    i18nKey: string;
    /** Path affiché dans le tag du prompt. Ex 'scrape', 'search'. */
    cwdPath: string;
    value: string;
    onChange: (v: string) => void;
    onSubmit: () => void;
    loading: boolean;
    user?: string;
    host?: string;
    pills?: Array<{ label: string; tone?: 'lime' | 'saffron' }>;
}

export function ToolPrompt({
    i18nKey,
    cwdPath,
    value,
    onChange,
    onSubmit,
    loading,
    user = 'software',
    host = 'rootaccess',
    pills = [],
}: ToolPromptProps) {
    const { t } = useTranslation();
    const inputRef = useRef<HTMLInputElement>(null);
    const [focused, setFocused] = useState(false);

    useEffect(() => {
        // Focus initial — sans scrollIntoView pour ne pas perturber la page
        const id = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 0);
        return () => window.clearTimeout(id);
    }, []);

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && !loading) {
            e.preventDefault();
            onSubmit();
        }
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        onChange(e.target.value);
    };

    const focusInput = () => inputRef.current?.focus({ preventScroll: true });

    // Faux curseur affiché uniquement quand l'input est vide ET non-focused
    // (sinon le caret natif fait le job).
    const showFakeCursor = !focused && value.length === 0;

    return (
        <div className="st-prompt-wrap">
            <div className="st-prompt-tagline">
                {t(`${i18nKey}.prompt.tagline`)}
            </div>
            <div className="st-prompt-line" onClick={focusInput}>
                <span className="st-prompt-tag">
                    [<b>{user}</b><span className="at">@</span><b>{host}</b>{' '}
                    <span className="pa">~/v1/{cwdPath}</span>]
                </span>
                <span className="st-prompt-sigil">$</span>
                <input
                    ref={inputRef}
                    type="text"
                    className="st-prompt-input"
                    value={value}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder={t(`${i18nKey}.prompt.placeholder`, '')}
                    spellCheck={false}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    aria-label={t(`${i18nKey}.prompt.aria`, cwdPath)}
                />
                {showFakeCursor && <span className="st-cursor" aria-hidden="true" />}
                {pills.length > 0 && (
                    <span className="st-pills">
                        {pills.map((p, i) => (
                            <span key={i} className={`st-pill${p.tone === 'saffron' ? ' warn' : ''}`}>
                                {p.label}
                            </span>
                        ))}
                    </span>
                )}
                <button
                    type="button"
                    className="st-run"
                    onClick={(e) => { e.stopPropagation(); onSubmit(); }}
                    disabled={loading || !value.trim()}
                    aria-label={t(`${i18nKey}.prompt.run`, 'exécuter')}
                >
                    {loading ? t(`${i18nKey}.prompt.running`, '…streaming') : 'run'}
                </button>
            </div>
        </div>
    );
}
