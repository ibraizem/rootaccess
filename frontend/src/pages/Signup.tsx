import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { AuthShell, OAuthButton } from '../components/auth/AuthShell';

const GoogleIcon = () => (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 7.9 3l5.7-5.7C34.5 6.5 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 16 19 13 24 13c3.1 0 5.8 1.1 7.9 3l5.7-5.7C34.5 6.5 29.6 4 24 4 16.4 4 9.8 8.4 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.5 0 10.4-2.1 14.1-5.6l-6.5-5.5c-2 1.4-4.7 2.3-7.6 2.3-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.7 39.6 16.3 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.3 5.7l6.5 5.5C41.4 35.5 44 30.1 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
);

const GitHubIcon = () => (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
        <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.87-1.54-3.87-1.54-.52-1.32-1.27-1.67-1.27-1.67-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.75 2.69 1.25 3.34.95.1-.74.4-1.25.72-1.54-2.55-.29-5.24-1.27-5.24-5.66 0-1.25.45-2.27 1.18-3.07-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.17.91-.25 1.89-.38 2.86-.39.97.01 1.95.14 2.86.39 2.18-1.48 3.14-1.17 3.14-1.17.62 1.58.23 2.75.11 3.04.74.8 1.18 1.82 1.18 3.07 0 4.4-2.69 5.36-5.25 5.65.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.68.8.56C20.21 21.39 23.5 17.08 23.5 12 23.5 5.65 18.35.5 12 .5z" />
    </svg>
);

export function Signup() {
    const navigate = useNavigate();
    const { login } = useAuth();
    const [formData, setFormData] = useState({
        email: '',
        password: '',
        organization_name: '',
    });
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError(null);
        try {
            const response = await api.post<{ token: string; user: any }>('/auth/register', formData);
            login(response.token, response.user);
            toast.success('Compte créé · Bienvenue 🚀');
            navigate('/dashboard');
        } catch (err: any) {
            toast.error(err.message || 'Registration failed');
            setError(err.message || 'Registration failed');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthShell
            titleBar="ROOTACCESS://SIGNUP"
            sectionTitle="CREATE ACCOUNT"
            command="useradd --org=$(input) --credits=2"
            tagline="No credit card required · €2 free credits on signup"
        >
            {/* OAuth */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <OAuthButton icon={<GoogleIcon />} label="Continue with GOOGLE" status="soon" />
                <OAuthButton icon={<GitHubIcon />} label="Continue with GITHUB" status="soon" />
            </div>

            {/* Divider */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    margin: '20px 0 16px',
                    color: 'var(--ra-fg-3)',
                    fontSize: 10,
                    letterSpacing: '0.2em',
                    fontWeight: 600,
                }}
            >
                <div style={{ flex: 1, borderTop: '1px dashed var(--ra-border)' }} />
                OR EMAIL
                <div style={{ flex: 1, borderTop: '1px dashed var(--ra-border)' }} />
            </div>

            {error && (
                <div className="ra-banner ra-banner-error" style={{ marginBottom: 12 }}>
                    {error}
                </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="ra-field">
                    <label className="ra-label">Organization</label>
                    <input
                        type="text"
                        required
                        className="ra-input"
                        placeholder="acme corp"
                        value={formData.organization_name}
                        onChange={(e) => setFormData({ ...formData, organization_name: e.target.value })}
                        autoComplete="organization"
                    />
                </div>
                <div className="ra-field">
                    <label className="ra-label">Email</label>
                    <input
                        type="email"
                        required
                        className="ra-input"
                        placeholder="name@company.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        autoComplete="email"
                    />
                </div>
                <div className="ra-field">
                    <label className="ra-label">Password</label>
                    <input
                        type="password"
                        required
                        minLength={8}
                        className="ra-input"
                        placeholder="••••••••"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        autoComplete="new-password"
                    />
                    <div className="ra-helper">8 chars min. stocké hash bcrypt côté serveur.</div>
                </div>
                <button type="submit" disabled={isLoading} className="ra-btn-primary" style={{ marginTop: 6 }}>
                    {isLoading ? (
                        <>
                            <Loader2 className="animate-spin" size={14} /> creating account
                        </>
                    ) : (
                        'create account'
                    )}
                </button>
            </form>

            <div
                style={{
                    marginTop: 16,
                    textAlign: 'center',
                    fontSize: 11,
                    color: 'var(--ra-fg-3)',
                    letterSpacing: '0.05em',
                }}
            >
                already have an account?{' '}
                <Link to="/login" style={{ color: 'var(--ra-accent)', textDecoration: 'none', fontWeight: 600 }}>
                    sign in
                </Link>
            </div>
        </AuthShell>
    );
}
