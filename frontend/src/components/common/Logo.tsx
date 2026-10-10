import { Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Logo({ className = "" }: { className?: string }) {
    return (
        <Link to="/" className={`flex items-center gap-2 group relative ${className}`}>
            <Terminal className="w-5 h-5 text-green-500 relative z-10" />
            <span className="text-xl font-bold text-white tracking-tight relative z-10">
                RootAccess <span className="text-green-500 animate-pulse">[ _ ]</span>
            </span>
        </Link>
    );
}
