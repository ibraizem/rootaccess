import { motion } from 'framer-motion';
import { Download, ShieldCheck, Copy, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';

interface PaletteColor {
    name: string;
    hex: string;
    border?: string;
}

export function BrandAssetsPage() {
    const { t } = useTranslation();
    const [copied, setCopied] = useState<string | null>(null);

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        setCopied(text);
        setTimeout(() => setCopied(null), 2000);
    };

    const colors: PaletteColor[] = [
        { name: "SOTA Green",  hex: "#22c55e" },
        { name: "Deep Space",  hex: "#0a0a0f", border: '1px solid var(--ra-border)' },
        { name: "Cyber Gray",  hex: "#1f2937" },
        { name: "Electric Blue", hex: "#3b82f6" },
    ];

    const brandBorder = '1px solid var(--ra-border)';

    return (
        <div>
            {/* Hero */}
            <div className="ra-hero">
                <div className="ra-hero-prompt">
                    $ ls -la /etc/brand/
                </div>
                <h1 className="ra-hero-title">
                    {t('resource_pages.assets.title')}
                </h1>
                <p className="ra-hero-subtitle">
                    {t('resource_pages.assets.subtitle')}
                </p>
            </div>

            <div className="ra-section" style={{ borderBottom: 'none' }}>
                <div className="ra-container">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>

                        {/* ── Logotype ── */}
                        <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.15 }}
                        >
                            <div className="ra-section-title" style={{ marginBottom: 12 }}>
                                {t('resource_pages.assets.logo')}
                            </div>
                            <div
                                style={{
                                    position: 'relative',
                                    padding: 48,
                                    border: brandBorder,
                                    background: 'var(--ra-bg-1)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    overflow: 'hidden',
                                }}
                            >
                                <div
                                    style={{
                                        fontSize: 32,
                                        fontWeight: 700,
                                        letterSpacing: '-0.03em',
                                        color: 'var(--ra-fg-0)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 4,
                                    }}
                                >
                                    <span style={{ color: 'var(--ra-accent)' }}>ROOT</span>ACCESS
                                </div>
                                <button
                                    style={{
                                        position: 'absolute',
                                        bottom: 16,
                                        right: 16,
                                        padding: '10px 12px',
                                        border: brandBorder,
                                        background: 'var(--ra-bg-2)',
                                        color: 'var(--ra-fg-2)',
                                        cursor: 'pointer',
                                        fontFamily: 'inherit',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        fontSize: 11,
                                        fontWeight: 600,
                                        letterSpacing: '0.05em',
                                        textTransform: 'uppercase',
                                    }}
                                >
                                    <Download style={{ width: 14, height: 14 }} />
                                    SVG
                                </button>
                            </div>
                        </motion.div>

                        {/* ── Color Palette ── */}
                        <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.25 }}
                        >
                            <div className="ra-section-title" style={{ marginBottom: 12 }}>
                                {t('resource_pages.assets.palette')}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                {colors.map((color, idx) => (
                                    <div key={idx}>
                                        <div
                                            style={{
                                                height: 88,
                                                background: color.hex,
                                                border: color.border || brandBorder,
                                                marginBottom: 10,
                                            }}
                                        />
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
                                            <div>
                                                <p style={{ margin: 0, fontSize: 10, fontWeight: 700, color: 'var(--ra-fg-0)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                    {color.name}
                                                </p>
                                                <p style={{ margin: '2px 0 0', fontSize: 10, color: 'var(--ra-fg-3)', fontFamily: 'inherit' }}>
                                                    {color.hex}
                                                </p>
                                            </div>
                                            <button
                                                onClick={() => copyToClipboard(color.hex)}
                                                style={{
                                                    padding: '4px 6px',
                                                    border: brandBorder,
                                                    background: 'transparent',
                                                    color: 'var(--ra-fg-3)',
                                                    cursor: 'pointer',
                                                    fontFamily: 'inherit',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    fontSize: 11,
                                                }}
                                            >
                                                {copied === color.hex
                                                    ? <Check style={{ width: 12, height: 12, color: 'var(--ra-accent)' }} />
                                                    : <Copy style={{ width: 12, height: 12 }} />}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </motion.div>

                        {/* ── Typography ── */}
                        <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.35 }}
                        >
                            <div className="ra-section-title" style={{ marginBottom: 12 }}>
                                {t('resource_pages.assets.typo')}
                            </div>
                            <div style={{ padding: 20, border: brandBorder, background: 'var(--ra-bg-1)' }}>
                                <div style={{ marginBottom: 24 }}>
                                    <p style={{ margin: '0 0 8px', fontSize: 10, color: 'var(--ra-fg-3)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                                        {t('resource_pages.assets.font_primary')}
                                    </p>
                                    <p style={{ margin: 0, fontSize: 28, fontWeight: 700, color: 'var(--ra-fg-0)', letterSpacing: '-0.03em' }}>
                                        Outfit Semibold
                                    </p>
                                    <p style={{ margin: '8px 0 0', color: 'var(--ra-fg-2)', fontSize: 13, lineHeight: 1.5, maxWidth: 280 }}>
                                        {t('resource_pages.assets.typo_desc')}
                                    </p>
                                </div>
                                <div style={{ paddingTop: 20, borderTop: brandBorder }}>
                                    <p style={{ margin: '0 0 8px', fontSize: 10, color: 'var(--ra-fg-3)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                                        {t('resource_pages.assets.font_code')}
                                    </p>
                                    <p style={{ margin: 0, fontSize: 18, color: 'var(--ra-accent)', fontFamily: 'inherit' }}>
                                        JetBrains Mono
                                    </p>
                                    <div
                                        style={{
                                            marginTop: 12,
                                            padding: 12,
                                            background: 'var(--ra-bg-2)',
                                            border: '1px solid var(--ra-accent-dim)',
                                            fontSize: 11,
                                            color: 'var(--ra-accent)',
                                            fontFamily: 'inherit',
                                        }}
                                    >
                                        {t('resource_pages.assets.slogan')}
                                    </div>
                                </div>
                            </div>
                        </motion.div>

                        {/* ── Brand Signature ── */}
                        <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.45 }}
                        >
                            <div className="ra-section-title" style={{ marginBottom: 12 }}>
                                {t('resource_pages.assets.signature')}
                            </div>
                            <div
                                style={{
                                    padding: 24,
                                    border: brandBorder,
                                    borderLeft: '4px solid var(--ra-info)',
                                    background: 'var(--ra-bg-1)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                    textAlign: 'center',
                                    height: '100%',
                                }}
                            >
                                <div
                                    style={{
                                        width: 48,
                                        height: 48,
                                        border: brandBorder,
                                        background: 'var(--ra-bg-2)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        marginBottom: 16,
                                    }}
                                >
                                    <ShieldCheck style={{ width: 24, height: 24, color: 'var(--ra-info)' }} />
                                </div>
                                <p style={{ margin: '0 0 8px', color: 'var(--ra-fg-0)', fontWeight: 700, fontSize: 13, letterSpacing: '-0.01em' }}>
                                    TRUSTED INFRASTRUCTURE
                                </p>
                                <p style={{ margin: 0, color: 'var(--ra-fg-2)', fontSize: 10, lineHeight: 1.5, maxWidth: 260, textTransform: 'uppercase', letterSpacing: '0.1em', opacity: 0.6 }}>
                                    {t('resource_pages.assets.signature')}
                                </p>
                            </div>
                        </motion.div>

                    </div>
                </div>
            </div>
        </div>
    );
}
