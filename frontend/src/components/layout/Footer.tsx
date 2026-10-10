import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FOOTER_COLS, getProductFooterItems } from '../../constants/navigation';

/**
 * Footer — pattern terminal CLI brutaliste.
 *
 * Statusbar-style (dense, mono, accent vert pour le prompt), liens préfixés `▸`
 * sur hover. Hérite de la palette via les variables `--ra-*`.
 */
export function Footer() {
    const { t } = useTranslation();
    const year = new Date().getFullYear();

    return (
        <footer
            className="ra-mono"
            style={{
                background: 'var(--ra-bg-1)',
                borderTop: '1px solid var(--ra-border)',
            }}
        >
            <div className="max-w-7xl mx-auto px-6 py-8">
                {/* Top row — brand prompt + links + legal */}
                <div className="flex flex-col md:flex-row gap-6 md:gap-10 md:items-start justify-between">
                    {/* Brand */}
                    <div className="flex flex-col">
                        <div className="font-bold ra-fg-0" style={{ fontSize: '0.9375rem' }}>
                            RootAccess<span className="ra-logo-cursor">[ _ ]</span>
                        </div>
                        <div className="ra-tiny mt-1">
                            v2.0
                        </div>
                    </div>

                    {/* Resources */}
                    <FooterCol title="resources">
                        <FooterLink to="/docs">{t('footer.links.docs', 'docs')}</FooterLink>
                        <FooterLink to="/status">{t('footer.links.status', 'status')}</FooterLink>
                        <FooterExternal href="https://github.com/rootaccessai">
                            {t('footer.links.github', 'github')}
                        </FooterExternal>
                        <FooterLink to="/assets">{t('footer.links.assets', 'brand_assets')}</FooterLink>
                    </FooterCol>

                    {/* Products — all products in a 3-column grid */}
                    <div className="flex flex-col gap-1.5 min-w-[120px]">
                        <div className="ra-tiny pb-1" style={{ borderBottom: '1px dashed var(--ra-border)' }}>
                            // products
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-0 mt-1">
                            {getProductFooterItems().map((product) => (
                                <FooterLink key={product.key} to={product.path}>
                                    {product.label.replace('_', ' ')}
                                </FooterLink>
                            ))}
                        </div>
                    </div>

                    {/* Compare */}
                    <FooterCol title="compare">
                        {FOOTER_COLS.find(c => c.title === 'compare')?.items.map((item) => (
                            <FooterLink key={item.key} to={item.path}>
                                {item.label}
                            </FooterLink>
                        ))}
                    </FooterCol>

                    {/* Legal */}
                    <FooterCol title="legal">
                        {FOOTER_COLS.find(c => c.title === 'legal')?.items.map((item) => (
                            <FooterLink key={item.key} to={item.path}>
                                {t(`footer.legal.${item.key}`, item.label)}
                            </FooterLink>
                        ))}
                    </FooterCol>
                </div>

                {/* Bottom bar — ASCII divider + signature */}
                <div
                    className="mt-8 pt-4 flex flex-col md:flex-row gap-2 md:items-center justify-between ra-tiny"
                    style={{ borderTop: '1px dashed var(--ra-border)' }}
                >
                    <div className="flex items-center gap-2">
                        <span className="ra-accent">●</span>
                        <span>{t('footer.signature', 'crafted in paris')}</span>
                        <span className="ra-fg-3">/</span>
                        <span>{t('footer.rights', `mit · © ${year}`)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="ra-fg-3">api</span>
                        <span className="ra-pill ra-pill-active">up</span>
                    </div>
                </div>
            </div>
        </footer>
    );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-1.5 min-w-[120px]">
            <div className="ra-tiny pb-1" style={{ borderBottom: '1px dashed var(--ra-border)' }}>
                // {title}
            </div>
            <div className="flex flex-col gap-1 mt-1">{children}</div>
        </div>
    );
}

function FooterLink({ to, children }: { to: string; children: React.ReactNode }) {
    return (
        <Link
            to={to}
            className="group inline-flex items-center gap-1 ra-body hover:ra-fg-0 transition-colors lowercase"
        >
            <span className="ra-accent opacity-0 group-hover:opacity-100 transition-opacity">▸</span>
            {children}
        </Link>
    );
}

function FooterExternal({ href, children }: { href: string; children: React.ReactNode }) {
    return (
        <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1 ra-body hover:ra-fg-0 transition-colors lowercase"
        >
            <span className="ra-accent opacity-0 group-hover:opacity-100 transition-opacity">▸</span>
            {children}
            <span className="ra-fg-3 ml-0.5" style={{ fontSize: '0.625rem' }}>↗</span>
        </a>
    );
}
