import { useEffect, useContext } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { DocsLayout, TocContext } from '../components/layout/DocsLayout';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/atom-one-dark.css'; // SOTA Dark Theme

import { useTranslation } from 'react-i18next';

// Content Exports
import { introContent as introEn } from '../data/docs/en/intro';
import { answerApiContent as answerEn } from '../data/docs/en/answer';
import { searchApiContent as searchEn } from '../data/docs/en/search';
import { scrapeApiContent as scrapeEn } from '../data/docs/en/scrape';
import { crawlApiContent as crawlEn } from '../data/docs/en/crawl';
import { mapApiContent as mapEn } from '../data/docs/en/map';
import { youtubeApiContent as youtubeEn } from '../data/docs/en/youtube';
import { documentsApiContent as documentsEn } from '../data/docs/en/documents';
import { mapsApiContent as mapsEn } from '../data/docs/en/maps';
import { routeApiContent as routeEn } from '../data/docs/en/route';
import { mcpApiContent as mcpEn } from '../data/docs/en/mcp';
import { monitorApiContent as monitorEn } from '../data/docs/en/monitor';
import { translateApiContent as translateEn } from '../data/docs/en/translate';
import { rephraseApiContent as rephraseEn } from '../data/docs/en/rephrase';
import { quickStartContent as quickStartEn } from '../data/docs/en/quick-start';
import { authenticationContent as authEn } from '../data/docs/en/authentication';
import { rateLimitsContent as limitsEn } from '../data/docs/en/rate-limits';

import { introContent as introFr } from '../data/docs/fr/intro';
import { answerApiContent as answerFr } from '../data/docs/fr/answer';
import { searchApiContent as searchFr } from '../data/docs/fr/search';
import { scrapeApiContent as scrapeFr } from '../data/docs/fr/scrape';
import { crawlApiContent as crawlFr } from '../data/docs/fr/crawl';
import { mapApiContent as mapFr } from '../data/docs/fr/map';
import { youtubeApiContent as youtubeFr } from '../data/docs/fr/youtube';
import { documentsApiContent as documentsFr } from '../data/docs/fr/documents';
import { mapsApiContent as mapsFr } from '../data/docs/fr/maps';
import { routeApiContent as routeFr } from '../data/docs/fr/route';
import { mcpApiContent as mcpFr } from '../data/docs/fr/mcp';
import { monitorApiContent as monitorFr } from '../data/docs/fr/monitor';
import { translateApiContent as translateFr } from '../data/docs/fr/translate';
import { rephraseApiContent as rephraseFr } from '../data/docs/fr/rephrase';
import { quickStartContent as quickStartFr } from '../data/docs/fr/quick-start';
import { authenticationContent as authFr } from '../data/docs/fr/authentication';
import { rateLimitsContent as limitsFr } from '../data/docs/fr/rate-limits';

import { buildingAgentsContent as agentsEn } from '../data/docs/en/building-agents';
import { webRagContent as ragEn } from '../data/docs/en/web-rag';
import { seoCrawlContent as seoEn } from '../data/docs/en/seo-crawl';
import { youtubeRagContent as youtubeRagEn } from '../data/docs/en/youtube-rag';
import { zeroMindContent as zeroMindEn } from '../data/docs/en/zero-mind';

import { buildingAgentsContent as agentsFr } from '../data/docs/fr/building-agents';
import { webRagContent as ragFr } from '../data/docs/fr/web-rag';
import { seoCrawlContent as seoFr } from '../data/docs/fr/seo-crawl';
import { youtubeRagContent as youtubeRagFr } from '../data/docs/fr/youtube-rag';
import { zeroMindContent as zeroMindFr } from '../data/docs/fr/zero-mind';

// Platform reference (BYOK + Models)
import { byokContent as byokEn } from '../data/docs/en/byok';
import { modelsContent as modelsEn } from '../data/docs/en/models';
import { byokContent as byokFr } from '../data/docs/fr/byok';
import { modelsContent as modelsFr } from '../data/docs/fr/models';

// New billable endpoints docs (transcript, embed, brand, diff, batch)
import { transcriptApiContent as transcriptEn } from '../data/docs/en/transcript';
import { embedApiContent as embedEn } from '../data/docs/en/embed';
import { brandApiContent as brandEn } from '../data/docs/en/brand';
import { diffApiContent as diffEn } from '../data/docs/en/diff';
import { batchApiContent as batchEn } from '../data/docs/en/batch';

import { transcriptApiContent as transcriptFr } from '../data/docs/fr/transcript';
import { embedApiContent as embedFr } from '../data/docs/fr/embed';
import { brandApiContent as brandFr } from '../data/docs/fr/brand';
import { diffApiContent as diffFr } from '../data/docs/fr/diff';
import { batchApiContent as batchFr } from '../data/docs/fr/batch';

// Official SDKs hub + 9 sub-pages
import { sdksContent as sdksEn } from '../data/docs/en/sdks';
import { sdkTypescriptContent as sdkTsEn } from '../data/docs/en/sdk-typescript';
import { sdkPythonContent as sdkPyEn } from '../data/docs/en/sdk-python';
import { sdkRustContent as sdkRustEn } from '../data/docs/en/sdk-rust';
import { sdkGoContent as sdkGoEn } from '../data/docs/en/sdk-go';
import { sdkJavaContent as sdkJavaEn } from '../data/docs/en/sdk-java';
import { sdkDotnetContent as sdkDotnetEn } from '../data/docs/en/sdk-dotnet';
import { sdkPhpContent as sdkPhpEn } from '../data/docs/en/sdk-php';
import { sdkRubyContent as sdkRubyEn } from '../data/docs/en/sdk-ruby';
import { sdkElixirContent as sdkElixirEn } from '../data/docs/en/sdk-elixir';

import { sdksContent as sdksFr } from '../data/docs/fr/sdks';
import { sdkTypescriptContent as sdkTsFr } from '../data/docs/fr/sdk-typescript';
import { sdkPythonContent as sdkPyFr } from '../data/docs/fr/sdk-python';
import { sdkRustContent as sdkRustFr } from '../data/docs/fr/sdk-rust';
import { sdkGoContent as sdkGoFr } from '../data/docs/fr/sdk-go';
import { sdkJavaContent as sdkJavaFr } from '../data/docs/fr/sdk-java';
import { sdkDotnetContent as sdkDotnetFr } from '../data/docs/fr/sdk-dotnet';
import { sdkPhpContent as sdkPhpFr } from '../data/docs/fr/sdk-php';
import { sdkRubyContent as sdkRubyFr } from '../data/docs/fr/sdk-ruby';
import { sdkElixirContent as sdkElixirFr } from '../data/docs/fr/sdk-elixir';

// Helper to slugify text
const slugify = (text: string) => {
    return text
        .toString()
        .toLowerCase()
        .normalize('NFD') // Split accented characters
        .replace(/[\u0300-\u036f]/g, '') // Remove accents
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^\w\-]+/g, '')
        .replace(/\-\-+/g, '-');
};

// Placeholder content for now
const DocContent = ({ content }: { content: string }) => {
    const { setItems } = useContext(TocContext);
    const { pathname } = useLocation();

    // Scroll to top on content change
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);

    // Update TOC
    useEffect(() => {
        // Small delay to ensure rendering is done
        const timer = setTimeout(() => {
            const headings = Array.from(document.querySelectorAll('.ra-docs-prose h2, .ra-docs-prose h3'));
            const items = headings.map(h => ({
                id: h.id,
                text: h.textContent || '',
                level: parseInt(h.tagName.charAt(1))
            }));
            setItems(items);
        }, 100);
        return () => clearTimeout(timer);
    }, [content, setItems]);

    return (
        <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
            components={{
                h1: ({ node, children, ...props }) => <h1 className="text-4xl font-black mb-8 tracking-tight text-white" {...props}>{children}</h1>,
                h2: ({ node, children, ...props }) => {
                    const id = slugify(String(children));
                    return <h2 id={id} className="text-2xl font-bold mt-12 mb-6 text-white border-b border-white/10 pb-2 scroll-mt-24" {...props}>{children}</h2>
                },
                h3: ({ node, children, ...props }) => {
                    const id = slugify(String(children));
                    return <h3 id={id} className="text-xl font-bold mt-8 mb-4 text-white scroll-mt-24" {...props}>{children}</h3>
                },
                p: ({ node, ...props }) => <p className="mb-6 leading-relaxed text-gray-300" {...props} />,
                ul: ({ node, ...props }) => <ul className="list-disc list-outside mb-6 ml-6 text-gray-300 space-y-2" {...props} />,
                li: ({ node, ...props }) => <li className="pl-2" {...props} />,
                a: ({ node, ...props }) => <a className="text-purple-400 hover:text-purple-300 transition-colors border-b border-purple-500/30 hover:border-purple-500" {...props} />,
                blockquote: ({ node, ...props }) => <blockquote className="border-l-4 border-purple-500 pl-4 py-1 my-6 bg-purple-500/5 rounded-r-lg italic text-gray-300" {...props} />,
                code: ({ node, inline, className, children, ...props }: any) => {
                    const match = /language-(\w+)/.exec(className || '')
                    return !inline && match ? (
                        <div className="relative group my-6 border border-white/10 rounded-xl overflow-hidden bg-[#0a0a0f]">
                            <div className="flex items-center justify-between px-4 py-2 bg-[#15151a] border-b border-white/5 text-xs font-mono text-gray-500">
                                <span>{match[1].toUpperCase()}</span>
                                <button className="opacity-0 group-hover:opacity-100 transition-opacity hover:text-white">Copy</button>
                            </div>
                            <code className={`${className} block p-4 text-sm overflow-x-auto custom-scrollbar`} {...props}>
                                {children}
                            </code>
                        </div>
                    ) : (
                        <code className="bg-white/10 text-purple-300 px-1.5 py-0.5 rounded text-sm font-mono" {...props}>
                            {children}
                        </code>
                    )
                },
                table: ({ node, ...props }) => <div className="overflow-x-auto my-8 border border-white/10 rounded-xl"><table className="w-full divide-y divide-white/10 table-auto" {...props} /></div>,
                th: ({ node, ...props }) => <th className="px-4 py-3 text-left text-xs font-bold text-white uppercase tracking-wider bg-white/5 align-top break-words" {...props} />,
                td: ({ node, ...props }) => <td className="px-4 py-3 text-sm text-gray-300 border-t border-white/5 align-top break-words leading-relaxed" {...props} />,
            }}
        >
            {content}
        </ReactMarkdown>
    );
};

export const DocsPage = () => {
    const { i18n } = useTranslation();
    const lang = i18n.language.startsWith('fr') ? 'fr' : 'en';

    const getContent = (en: string, fr: string) => lang === 'fr' ? fr : en;

    return (
        <DocsLayout>
            <Routes>
                <Route index element={<DocContent content={getContent(introEn, introFr)} />} />
                <Route path="quick-start" element={<DocContent content={getContent(quickStartEn, quickStartFr)} />} />
                <Route path="authentication" element={<DocContent content={getContent(authEn, authFr)} />} />
                <Route path="rate-limits" element={<DocContent content={getContent(limitsEn, limitsFr)} />} />

                <Route path="answer" element={<DocContent content={getContent(answerEn, answerFr)} />} />
                <Route path="search" element={<DocContent content={getContent(searchEn, searchFr)} />} />
                <Route path="scrape" element={<DocContent content={getContent(scrapeEn, scrapeFr)} />} />
                <Route path="crawl" element={<DocContent content={getContent(crawlEn, crawlFr)} />} />
                <Route path="map" element={<DocContent content={getContent(mapEn, mapFr)} />} />
                <Route path="youtube" element={<DocContent content={getContent(youtubeEn, youtubeFr)} />} />
                <Route path="documents" element={<DocContent content={getContent(documentsEn, documentsFr)} />} />
                <Route path="maps" element={<DocContent content={getContent(mapsEn, mapsFr)} />} />
                <Route path="route" element={<DocContent content={getContent(routeEn, routeFr)} />} />
                <Route path="mcp" element={<DocContent content={getContent(mcpEn, mcpFr)} />} />
                <Route path="monitor" element={<DocContent content={getContent(monitorEn, monitorFr)} />} />
                <Route path="translate" element={<DocContent content={getContent(translateEn, translateFr)} />} />
                <Route path="rephrase" element={<DocContent content={getContent(rephraseEn, rephraseFr)} />} />

                <Route path="guides/agents" element={<DocContent content={getContent(agentsEn, agentsFr)} />} />
                <Route path="guides/rag" element={<DocContent content={getContent(ragEn, ragFr)} />} />
                <Route path="guides/seo" element={<DocContent content={getContent(seoEn, seoFr)} />} />
                <Route path="guides/youtube" element={<DocContent content={getContent(youtubeRagEn, youtubeRagFr)} />} />
                <Route path="guides/zero-mind" element={<DocContent content={getContent(zeroMindEn, zeroMindFr)} />} />

                {/* Platform reference */}
                <Route path="byok" element={<DocContent content={getContent(byokEn, byokFr)} />} />
                <Route path="models" element={<DocContent content={getContent(modelsEn, modelsFr)} />} />

                {/* New billable endpoints */}
                <Route path="transcript" element={<DocContent content={getContent(transcriptEn, transcriptFr)} />} />
                <Route path="embed" element={<DocContent content={getContent(embedEn, embedFr)} />} />
                <Route path="brand" element={<DocContent content={getContent(brandEn, brandFr)} />} />
                <Route path="diff" element={<DocContent content={getContent(diffEn, diffFr)} />} />
                <Route path="batch" element={<DocContent content={getContent(batchEn, batchFr)} />} />

                {/* Official SDKs */}
                <Route path="sdks" element={<DocContent content={getContent(sdksEn, sdksFr)} />} />
                <Route path="sdks/typescript" element={<DocContent content={getContent(sdkTsEn, sdkTsFr)} />} />
                <Route path="sdks/python" element={<DocContent content={getContent(sdkPyEn, sdkPyFr)} />} />
                <Route path="sdks/rust" element={<DocContent content={getContent(sdkRustEn, sdkRustFr)} />} />
                <Route path="sdks/go" element={<DocContent content={getContent(sdkGoEn, sdkGoFr)} />} />
                <Route path="sdks/java" element={<DocContent content={getContent(sdkJavaEn, sdkJavaFr)} />} />
                <Route path="sdks/dotnet" element={<DocContent content={getContent(sdkDotnetEn, sdkDotnetFr)} />} />
                <Route path="sdks/php" element={<DocContent content={getContent(sdkPhpEn, sdkPhpFr)} />} />
                <Route path="sdks/ruby" element={<DocContent content={getContent(sdkRubyEn, sdkRubyFr)} />} />
                <Route path="sdks/elixir" element={<DocContent content={getContent(sdkElixirEn, sdkElixirFr)} />} />

                <Route path="*" element={<div className="text-center py-20"><h1 className="text-4xl text-white font-bold mb-4">404</h1><p className="text-gray-400">Doc not found</p></div>} />
            </Routes>
        </DocsLayout>
    );
};
