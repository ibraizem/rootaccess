import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MarketingPageShell from '@/components/landing/MarketingPageShell';

type LegalI18nKey = 'legalPages.terms' | 'legalPages.privacy' | 'legalPages.mentions';

interface Section {
  title: string;
  body: string;
}

interface Props {
  i18nKey: LegalI18nKey;
}

export function LegalLayout({ i18nKey }: Props) {
  const { t } = useTranslation();
  const sections = t(`${i18nKey}.sections`, { returnObjects: true }) as readonly Section[];

  return (
    <MarketingPageShell>
      <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
        <span className="text-xs font-bold tracking-[0.06em] uppercase text-slate-500">
          {t(`${i18nKey}.eyebrow`)}
        </span>
        <h1 className="mt-4 text-[clamp(2rem,3.6vw,3rem)] font-extrabold tracking-[-0.03em] leading-[1.05] max-w-[22ch] text-slate-900">
          {t(`${i18nKey}.title`)}
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          {t('legalPages.lastUpdatedLabel')} · {t(`${i18nKey}.lastUpdated`)}
        </p>
        <p className="mt-5 text-base leading-relaxed text-slate-600">
          {t(`${i18nKey}.intro`)}
        </p>
      </section>

      <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20 lg:pb-24">
        <div className="grid grid-cols-[200px_1fr] gap-8 items-start max-lg:grid-cols-1">
          <aside className="sticky top-24 self-start max-lg:static max-lg:mb-8">
            <div className="text-[11px] font-bold tracking-[0.06em] uppercase text-slate-500 mb-3">
              {t('legalPages.tocLabel')}
            </div>
            <ol className="list-none p-0 m-0 flex flex-col gap-2">
              {sections.map((s, i) => (
                <li key={i}>
                  <a
                    href={`#sec-${i + 1}`}
                    className="text-xs text-slate-500 hover:text-indigo-600 no-underline block leading-relaxed transition-colors"
                  >
                    <span className="font-bold mr-1.5 text-indigo-500">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </aside>

          <article className="max-w-[720px]">
            {sections.map((s, i) => (
              <section
                key={i}
                id={`sec-${i + 1}`}
                className="py-8 scroll-mt-24"
                style={{ borderTop: i === 0 ? 'none' : '1px solid #e2e8f0' }}
              >
                <span className="text-[11px] font-bold tracking-[0.08em] text-indigo-500">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h2 className="text-[22px] font-bold tracking-[-0.02em] mt-1.5 mb-3.5 text-slate-900">
                  {s.title}
                </h2>
                <div className="text-[15px] leading-relaxed text-slate-600 whitespace-pre-wrap">
                  {s.body}
                </div>
              </section>
            ))}
            <p className="mt-6 p-5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
              {t('legalPages.contactLine')}&nbsp;
              <a href="mailto:legal@allax.ai" className="text-indigo-600 hover:text-indigo-800">legal@allax.ai</a> —&nbsp;
              <Link to="/legal/privacy" className="text-indigo-600 hover:text-indigo-800">Privacy</Link> ·&nbsp;
              <Link to="/legal/terms" className="text-indigo-600 hover:text-indigo-800">Terms</Link> ·&nbsp;
              <Link to="/legal/mentions" className="text-indigo-600 hover:text-indigo-800">Legal notice</Link>
            </p>
          </article>
        </div>
      </section>
    </MarketingPageShell>
  );
}
