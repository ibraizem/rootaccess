import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../contexts/ThemeContext';
import { Sun, Moon, ChevronDown } from 'lucide-react';
import { getProductNavItems, getUseCaseNavItems } from '../../constants/navigation';

/**
 * Navbar publique — pattern terminal CLI.
 *
 * Sticky h-12, fond plein `--ra-bg-1`, border-bottom 1px `--ra-border`.
 * Items préfixés `[NN]`, dropdowns en `.ra-box` sans glow ni shadow.
 * Toggle theme (sun/moon) + toggle lang FR/EN intégrés à droite.
 *
 * Plus de `position: fixed` ; les pages publiques n'ont donc plus besoin de
 * compenser avec `pt-16/pt-20/pt-32` — ces paddings ont été purgés.
 */
export function Navbar() {
    const { t, i18n } = useTranslation();
    const { isAuthenticated, logout } = useAuth();
    const { theme, toggle: toggleTheme } = useTheme();
    const [activeMenu, setActiveMenu] = useState<string | null>(null);

    // Utilisation des constantes centralisées
    const productItems: NavDropdownItem[] = getProductNavItems().map(p => ({
        label: p.label,
        desc: p.desc,
        to: p.path
    }));

    const usecaseItems: NavDropdownItem[] = getUseCaseNavItems().map(uc => ({
        label: uc.label,
        desc: uc.desc,
        to: uc.path
    }));

    return (
        <nav
            className="sticky top-0 z-50 ra-mono"
            style={{
                background: 'var(--ra-bg-1)',
                borderBottom: '1px solid var(--ra-border)',
            }}
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
                <div className="flex items-center justify-between h-14">
                    {/* Brand */}
                    <Link
                        to="/"
                        className="flex items-center gap-1 font-bold ra-fg-0"
                        style={{ fontSize: '0.9375rem' }}
                        onMouseEnter={() => setActiveMenu(null)}
                    >
                        <span>RootAccess</span>
                        <span className="ra-logo-cursor">[ _ ]</span>
                    </Link>

                    {/* Desktop menu */}
                    <div className="hidden md:flex items-center gap-px" onMouseLeave={() => setActiveMenu(null)}>
                        <NavDropdown
                            id="product"
                            label={t('nav.product', 'product')}
                            index="01"
                            items={productItems}
                            active={activeMenu === 'product'}
                            setActive={setActiveMenu}
                        />
                        <NavDropdown
                            id="usecases"
                            label={t('nav.use_cases', 'use_cases')}
                            index="02"
                            items={usecaseItems}
                            active={activeMenu === 'usecases'}
                            setActive={setActiveMenu}
                        />
                        <NavLink to="/pricing" index="03" label={t('nav.pricing', 'pricing')} />
                        <NavLink to="/company" index="04" label={t('nav.company', 'company')} />
                        <NavLink to="/docs" index="05" label={t('nav.docs', 'docs')} />
                    </div>

                    {/* Right toolbar */}
                    <div className="flex items-center gap-1">
                        {/* Theme toggle */}
                        <button
                            onClick={toggleTheme}
                            className="flex items-center justify-center w-7 h-7 ra-fg-1 hover:ra-fg-0 transition-colors"
                            style={{ border: '1px solid var(--ra-border)' }}
                            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                            aria-label="Toggle theme"
                        >
                            {theme === 'dark' ? <Sun size={12} /> : <Moon size={12} />}
                        </button>

                        {/* Lang toggle */}
                        <div
                            className="hidden sm:flex items-center"
                            style={{ border: '1px solid var(--ra-border)' }}
                        >
                            <LangBtn code="en" active={i18n.language?.startsWith('en') ?? false} onClick={() => i18n.changeLanguage('en')} />
                            <LangBtn code="fr" active={i18n.language?.startsWith('fr') ?? false} onClick={() => i18n.changeLanguage('fr')} />
                        </div>

                        <div className="hidden sm:block w-px h-5 mx-1" style={{ background: 'var(--ra-border)' }} />

                        {/* Auth */}
                        {!isAuthenticated ? (
                            <>
                                <Link
                                    to="/login"
                                    className="hidden sm:inline-flex items-center px-2.5 h-7 text-xs ra-fg-1 hover:ra-fg-0 transition-colors lowercase"
                                >
                                    login
                                </Link>
                                <Link
                                    to="/signup"
                                    className="inline-flex items-center px-3 h-7 text-xs font-semibold lowercase tracking-wider"
                                    style={{
                                        background: 'var(--ra-accent)',
                                        color: 'var(--ra-bg-0)',
                                        border: '1px solid var(--ra-accent)',
                                    }}
                                >
                                    &gt; signup
                                </Link>
                            </>
                        ) : (
                            <>
                                <Link
                                    to="/dashboard"
                                    className="inline-flex items-center px-2.5 h-7 text-xs ra-fg-1 hover:ra-fg-0 transition-colors lowercase"
                                >
                                    dashboard
                                </Link>
                                <button
                                    onClick={logout}
                                    className="inline-flex items-center px-2.5 h-7 text-xs ra-fg-2 hover:ra-error transition-colors lowercase"
                                    style={{ border: '1px solid var(--ra-border)' }}
                                >
                                    logout
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </nav>
    );
}

// ───────────────────────────────────────────────────────────────────────────

interface NavDropdownItem {
    label: string;
    desc: string;
    to: string;
}

function NavDropdown({
    id, label, index, items, active, setActive,
}: {
    id: string; label: string; index: string;
    items: NavDropdownItem[];
    active: boolean; setActive: (id: string | null) => void;
}) {
    return (
        <div
            className="relative"
            onMouseEnter={() => setActive(id)}
        >
            <button
                className={`flex items-center gap-1.5 px-3 h-14 ra-meta transition-colors ${active ? 'ra-fg-0' : 'hover:ra-fg-0'}`}
                style={{
                    borderBottom: active ? '2px solid var(--ra-accent)' : '2px solid transparent',
                    marginBottom: '-1px',
                }}
            >
                <span className="ra-fg-3 tabular-nums">[{index}]</span>
                <span>{label}</span>
                <ChevronDown size={10} className={`transition-transform ${active ? 'rotate-180 ra-accent' : 'ra-fg-3'}`} />
            </button>

            <AnimatePresence>
                {active && (
                    <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={{ duration: 0.12, ease: 'linear' }}
                        className="absolute left-0 top-full w-80"
                    >
                        <div
                            className="ra-box-tight"
                            style={{
                                background: 'var(--ra-bg-1)',
                                border: '1px solid var(--ra-border)',
                                marginTop: '0',
                                padding: '0.25rem',
                                maxHeight: 'calc(100vh - 120px)',
                                overflowY: 'auto',
                            }}
                        >
                            {items.map((item, i) => (
                                <Link
                                    key={item.to}
                                    to={item.to}
                                    className="flex items-start gap-2 px-2.5 py-2 transition-colors group"
                                    onClick={() => setActive(null)}
                                >
                                    <span className="ra-fg-3 text-[10px] tabular-nums mt-0.5 w-6">[{String(i + 1).padStart(2, '0')}]</span>
                                    <div className="flex-1 min-w-0">
                                        <div className="text-xs ra-fg-1 group-hover:ra-fg-0 transition-colors lowercase font-medium">
                                            <span className="ra-accent opacity-0 group-hover:opacity-100">▸ </span>
                                            {item.label}
                                        </div>
                                        <div className="text-[10px] ra-fg-3 mt-0.5 leading-snug">{item.desc}</div>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function NavLink({ to, index, label }: { to: string; index: string; label: string }) {
    return (
        <Link
            to={to}
            className="flex items-center gap-1.5 px-3 h-14 ra-meta hover:ra-fg-0 transition-colors"
        >
            <span className="ra-fg-3 tabular-nums">[{index}]</span>
            <span>{label}</span>
        </Link>
    );
}

function LangBtn({ code, active, onClick }: { code: string; active: boolean; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className="px-2 h-7 text-[10px] uppercase tracking-widest transition-colors"
            style={{
                background: active ? 'var(--ra-accent)' : 'transparent',
                color: active ? 'var(--ra-bg-0)' : 'var(--ra-fg-2)',
                fontWeight: active ? 600 : 400,
            }}
        >
            {code}
        </button>
    );
}
