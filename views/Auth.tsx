import React, { useState } from 'react';
import { ArrowRight, Brain, Code2, Loader2, Lock, Mail, Swords, User } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../components/AuthContext';

const AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/invalid-login-credentials': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'No account exists for this email.',
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/popup-closed-by-user': 'The Google sign-in window was closed before finishing.',
  'auth/cancelled-popup-request': 'The Google sign-in window was closed before finishing.',
  'auth/popup-blocked': 'Your browser blocked the sign-in popup. Allow popups and try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/operation-not-allowed': 'This sign-in method is not enabled for this project.',
};

const authErrorMessage = (error: unknown): string => {
  const code = (error as { code?: string })?.code;
  if (code && AUTH_ERRORS[code]) {
    return AUTH_ERRORS[code];
  }
  return error instanceof Error ? error.message : 'Unable to sign in. Please try again.';
};

const highlights = [
  { icon: Code2, title: 'Practice', text: 'AI-generated problems with an in-browser editor and runner.' },
  { icon: Swords, title: 'Compete', text: 'Real-time 1v1 battles against other developers.' },
  { icon: Brain, title: 'Learn', text: 'Visualize execution and get concepts explained simply.' },
];

export const Auth: React.FC = () => {
  const { authEnabled, loginWithGoogle, loginWithEmail, registerWithEmail, resetPassword } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState<'FORM' | 'GOOGLE' | 'RESET' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formData, setFormData] = useState({ username: '', email: '', password: '' });

  const updateField = (field: keyof typeof formData) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setFormData((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setLoading('FORM');

    try {
      if (isLogin) {
        await loginWithEmail(formData.email.trim(), formData.password);
      } else {
        await registerWithEmail(formData.username, formData.email.trim(), formData.password);
      }
      // App switches to the dashboard once Firebase reports the signed-in user.
    } catch (submitError) {
      setError(authErrorMessage(submitError));
    } finally {
      setLoading(null);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
    setLoading('GOOGLE');
    try {
      await loginWithGoogle();
    } catch (loginError) {
      setError(authErrorMessage(loginError));
    } finally {
      setLoading(null);
    }
  };

  const handleResetPassword = async () => {
    setError(null);
    setNotice(null);
    if (!formData.email.trim()) {
      setError('Enter your email address above, then choose "Forgot password?" again.');
      return;
    }
    setLoading('RESET');
    try {
      await resetPassword(formData.email.trim());
      setNotice('If an account exists for this email, a password reset link is on its way.');
    } catch (resetError) {
      setError(authErrorMessage(resetError));
    } finally {
      setLoading(null);
    }
  };

  const busy = loading !== null;

  return (
    <div className="flex h-full w-full overflow-y-auto bg-slate-950 text-slate-100">
      <div className="mx-auto grid min-h-full w-full max-w-6xl items-center gap-10 px-4 py-10 md:px-8 lg:grid-cols-2 lg:gap-16">
        <section className="hidden lg:block">
          <BrandMark />
          <h1 className="mt-10 max-w-lg text-4xl font-semibold leading-tight tracking-tight text-white">
            Sharpen your coding skills, one challenge at a time.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-slate-400">
            Practice problems, compete in live battles, and learn concepts with AI-powered tools — all in one workspace.
          </p>

          <ul className="mt-10 space-y-5">
            {highlights.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-sky-300">
                  <Icon size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{title}</p>
                  <p className="mt-0.5 text-sm text-slate-400">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card mx-auto w-full max-w-md p-6 shadow-2xl sm:p-8">
          <div className="lg:hidden">
            <BrandMark />
          </div>

          <div className="mt-8 lg:mt-0">
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              {isLogin ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              {isLogin ? 'Sign in to continue to SyntaxArena.' : 'Start practicing and competing in minutes.'}
            </p>
          </div>

          {!authEnabled && (
            <div className="mt-6 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              Sign-in is not configured for this environment. Add the <code className="font-mono text-xs">VITE_FIREBASE_*</code> variables to enable it.
            </div>
          )}

          {error && (
            <div role="alert" className="mt-6 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}
          {notice && (
            <div role="status" className="mt-6 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
              {notice}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={!authEnabled || busy}
            className="btn-secondary mt-6 h-11 w-full"
          >
            {loading === 'GOOGLE' ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
              </svg>
            )}
            Continue with Google
          </button>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-xs text-slate-500">or with email</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
            {!isLogin && (
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-300">Username</span>
                <div className="relative">
                  <User size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    autoComplete="username"
                    value={formData.username}
                    onChange={updateField('username')}
                    className="input pl-10"
                    placeholder="Your display name"
                  />
                </div>
              </label>
            )}

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-300">Email</span>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={formData.email}
                  onChange={updateField('email')}
                  className="input pl-10"
                  placeholder="you@example.com"
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-slate-300">
                Password
                {isLogin && (
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    disabled={!authEnabled || busy}
                    className="text-xs font-medium text-sky-300 hover:text-sky-200 disabled:opacity-50"
                  >
                    {loading === 'RESET' ? 'Sending…' : 'Forgot password?'}
                  </button>
                )}
              </span>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  value={formData.password}
                  onChange={updateField('password')}
                  className="input pl-10"
                  placeholder={isLogin ? 'Your password' : 'At least 6 characters'}
                />
              </div>
            </label>

            <button type="submit" disabled={!authEnabled || busy} className="btn-primary h-11 w-full">
              {loading === 'FORM' ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
              {isLogin ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-400">
            {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsLogin((value) => !value);
                setError(null);
                setNotice(null);
              }}
              className="font-semibold text-sky-300 hover:text-sky-200"
            >
              {isLogin ? 'Create one' : 'Sign in'}
            </button>
          </p>
        </section>
      </div>
    </div>
  );
};
