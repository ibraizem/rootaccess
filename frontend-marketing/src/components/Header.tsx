import { Link, useLocation } from 'react-router-dom';
import { Logo } from './Logo';

export function Header() {
  const location = useLocation();
  const isPlayground = location.pathname === '/playground';

  return (
    <header className="fixed top-0 inset-x-0 z-50 backdrop-blur-xl bg-[#09090b]/80 border-b border-[#27272a]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 no-underline">
          <Logo size="sm" />
          <span className="font-display font-semibold text-[15px] tracking-tight text-[#fafafa]">RootAccess</span>
          <span className="font-mono text-[10px] text-[#71717a]">v2</span>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {[
            { href: '/playground', label: 'Playground', active: isPlayground },
            { href: '/#pricing', label: 'Pricing' },
            { href: '/#faq', label: 'FAQ' },
          ].map(item => (
            <Link
              key={item.href}
              to={item.href}
              className={`px-3 py-1.5 text-[13px] font-medium rounded-lg transition-colors no-underline ${
                item.active
                  ? 'text-[#fafafa] bg-[#18181b]'
                  : 'text-[#a1a1aa] hover:text-[#fafafa] hover:bg-[#18181b]'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to="/signin"
            className="px-3 py-1.5 text-[13px] font-medium text-[#a1a1aa] hover:text-[#fafafa] rounded-lg hover:bg-[#18181b] transition-colors no-underline"
          >
            Sign in
          </Link>
          <Link
            to="/signup"
            className="px-4 py-1.5 text-[13px] font-semibold bg-[#22c55e] text-[#000] rounded-full hover:bg-[#16a34a] transition-colors no-underline"
          >
            Get API key
          </Link>
        </div>
      </div>
    </header>
  );
}
