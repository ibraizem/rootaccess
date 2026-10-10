import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';

export function SignupPage() {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="pt-14 min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="font-display text-2xl font-semibold text-[#fafafa] mb-2">Create your account</h1>
          <p className="text-sm text-[#a1a1aa]">€2 free credit. No card required.</p>
        </div>

        <div className="bg-[#18181b] border border-[#27272a] rounded-2xl p-6 sm:p-8">
          <form onSubmit={e => e.preventDefault()} className="space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-[#fafafa] mb-1.5">Email</label>
              <input
                type="email"
                placeholder="you@company.com"
                className="w-full px-3.5 py-2.5 bg-[#09090b] border border-[#27272a] rounded-lg text-[14px] text-[#fafafa] placeholder:text-[#71717a] focus:outline-none focus:border-[#22c55e]/50 focus:ring-1 focus:ring-[#22c55e]/20 transition-colors"
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#fafafa] mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 pr-10 bg-[#09090b] border border-[#27272a] rounded-lg text-[14px] text-[#fafafa] placeholder:text-[#71717a] focus:outline-none focus:border-[#22c55e]/50 focus:ring-1 focus:ring-[#22c55e]/20 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717a] hover:text-[#fafafa] transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-[#22c55e] text-[#000] font-semibold text-[14px] rounded-lg hover:bg-[#16a34a] transition-colors"
            >
              Create account
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-[#27272a] text-center">
            <p className="text-[13px] text-[#a1a1aa]">
              Already have an account?{' '}
              <Link to="/signin" className="text-[#22c55e] hover:text-[#16a34a] font-medium transition-colors no-underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
