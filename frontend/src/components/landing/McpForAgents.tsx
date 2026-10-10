/**
 * McpForAgents — section MCP : config JSON + 17 outils.
 * Classes CSS `.ra-lp-mcp-*` + i18n FR/EN via t('landing_v2.mcp.*').
 */

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

const MCP_CONFIG = `{
  "mcpServers": {
    "rootaccess": {
      "command": "npx",
      "args": ["@rootaccess/mcp-server"],
      "env": {
        "ROOTACCESS_API_KEY": "$ROOTACCESS_API_KEY"
      }
    }
  }
}`;

const TOOLS = [
    'rootaccess_answer',     'rootaccess_search',       'rootaccess_scrape',
    'rootaccess_crawl',      'rootaccess_map',          'rootaccess_maps_search',
    'rootaccess_maps_reviews','rootaccess_documents',   'rootaccess_transcript',
    'rootaccess_translate',  'rootaccess_batch',        'rootaccess_brand',
    'rootaccess_diff',       'rootaccess_embed',        'rootaccess_leads',
    'rootaccess_rephrase',   'rootaccess_route',
];

export function McpForAgents() {
    const { t } = useTranslation();
    return (
        <section className="ra-lp ra-lp-section">
            <div className="ra-lp-container ra-lp-grid-2">
                <div>
                    <div className="ra-lp-kicker">{t('landing_v2.mcp.kicker', '// mcp server')}</div>
                    <h2 className="ra-lp-h2">
                        {t('landing_v2.mcp.title_a', '17 tools, any MCP client.')}{' '}
                        <em>{t('landing_v2.mcp.title_b_em', 'Free routing.')}</em>
                    </h2>
                    <p className="ra-lp-lead" style={{ marginBottom: 20 }}>
                        {t('landing_v2.mcp.body', '')}
                    </p>

                    <ul className="ra-lp-mcp-points">
                        {[1, 2, 3, 4].map((i) => (
                            <li key={i} className="ra-lp-mcp-point">
                                {t(`landing_v2.mcp.point_${i}`, '')}
                            </li>
                        ))}
                    </ul>

                    <Link
                        to="/product/mcp"
                        className="ra-lp-btn ra-lp-btn-ghost"
                        style={{ borderColor: 'var(--ra-lp-accent)', color: 'var(--ra-lp-accent)' }}
                    >
                        {t('landing_v2.mcp.cta', 'mcp docs →')}
                    </Link>
                </div>

                <div>
                    <article className="ra-lp-mcp-config">
                        <header className="ra-lp-mcp-config-head">
                            <span>{t('landing_v2.mcp.config_path', '~/.config/claude/mcp.json')}</span>
                            <span className="ra-lp-mcp-config-meta">{t('landing_v2.mcp.config_meta', '● minimal config')}</span>
                        </header>
                        <pre>{MCP_CONFIG}</pre>
                    </article>

                    <article className="ra-lp-mcp-tools">
                        <div className="ra-lp-mcp-tools-head">
                            {t('landing_v2.mcp.tools_label', '// available tools (17)')}
                        </div>
                        <div className="ra-lp-mcp-tools-grid">
                            {TOOLS.map((tool) => (
                                <span key={tool} className="ra-lp-mcp-tool">{tool}</span>
                            ))}
                        </div>
                    </article>
                </div>
            </div>
        </section>
    );
}

export default McpForAgents;
