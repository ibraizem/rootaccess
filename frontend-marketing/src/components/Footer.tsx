import { Link } from 'react-router-dom';
import { Logo } from './Logo';

export function Footer() {
  return (
    <footer className="border-t border-[#27272a] bg-[#09090b]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12">
          <div className="col-span-2 md:col-span-1">
            <Link to="/" className="flex items-center gap-2 no-underline mb-4">
              <Logo size="sm" />
              <span className="font-display font-semibold text-[15px] text-[#fafafa]">RootAccess</span>
            </Link>
            <p className="text-[13px] text-[#a1a1aa] leading-relaxed mb-4">
              The web infrastructure for AI agents. Search, scrape, answer, extract — one API.
            </p>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#22c55e]/10 text-[#22c55e] text-[11px] font-mono rounded-full border border-[#22c55e]/20">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse" />
              All systems operational
            </span>
          </div>

          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-wider text-[#71717a] mb-4">Product</h4>
            <ul className="space-y-2.5">
              {[
                { href: '/playground', label: 'Playground' },
                { href: '/#pricing', label: 'Pricing' },
                { href: '/#capabilities', label: 'Capabilities' },
                { href: '/#faq', label: 'FAQ' },
              ].map(item => (
                <li key={item.href}>
                  <Link to={item.href} className="text-[13px] text-[#a1a1aa] hover:text-[#fafafa] transition-colors no-underline">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-wider text-[#71717a] mb-4">Resources</h4>
            <ul className="space-y-2.5">
              {['Documentation', 'API Reference', 'Changelog', 'Status'].map(item => (
                <li key={item}>
                  <a href="#" className="text-[13px] text-[#a1a1aa] hover:text-[#fafafa] transition-colors no-underline">
                    {item}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-wider text-[#71717a] mb-4">Connect</h4>
            <ul className="space-y-2.5">
              {['GitHub', 'Discord', 'Twitter', 'Blog'].map(item => (
                <li key={item}>
                  <a href="#" className="text-[13px] text-[#a1a1aa] hover:text-[#fafafa] transition-colors no-underline">
                    {item}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-[#27272a] flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-mono text-[11px] text-[#71717a]">
            &copy; 2026 RootAccess. All rights reserved.
          </p>
          <div className="flex items-center gap-4">
            <a href="#" className="font-mono text-[11px] text-[#71717a] hover:text-[#fafafa] transition-colors no-underline">Privacy</a>
            <a href="#" className="font-mono text-[11px] text-[#71717a] hover:text-[#fafafa] transition-colors no-underline">Terms</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
