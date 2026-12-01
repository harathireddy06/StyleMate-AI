import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, AlertCircle, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthPageProps {
  initialMode?: 'login' | 'signup';
  onBack: () => void;
}

function validatePassword(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(pw)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(pw)) return 'Password must include at least one lowercase letter.';
  if (!/[0-9]/.test(pw)) return 'Password must include at least one number.';
  return null;
}

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode = 'login', onBack }) => {
  const { loginWithGoogle, loginWithEmail, registerWithEmail, resetPassword } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      setLoading(true);
      try {
        await resetPassword(email.trim());
        setNotice('Password reset instructions have been sent to your email address.');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Could not send reset email.';
        setError(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (!displayName.trim()) {
        setError('Please enter your preferred display name.');
        return;
      }
      const pwError = validatePassword(password);
      if (pwError) {
        setError(pwError);
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        await registerWithEmail(email.trim(), password, displayName.trim());
        setNotice('Account created. A verification email has been sent—please verify your email or use Google Sign-In for instant access.');
      } else {
        await loginWithEmail(email.trim(), password);
      }
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Authentication failed.';
      if (raw.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in is not yet enabled in the Firebase Console (Authentication > Sign-in method). Use "Continue with Google" below for immediate access, or enable Email/Password in Firebase Console.'
        );
      } else {
        setError(raw.replace(/^Firebase:\s*/i, ''));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413] flex flex-col justify-between p-6">
      <div className="max-w-[1100px] w-full mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-[#5C5852] hover:text-[#141413] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>
      </div>

      <div className="max-w-md w-full mx-auto bg-white border border-[#E5E0D8] rounded-xl p-8 space-y-6 my-8">
        <div className="space-y-2">
          <div className="font-editorial text-2xl font-semibold">StyleMate AI</div>
          <h1 className="text-xl font-semibold text-[#141413]">
            {mode === 'signup'
              ? 'Create your private styling account'
              : mode === 'reset'
                ? 'Reset your password'
                : 'Welcome back'}
          </h1>
          <p className="text-sm text-[#5C5852]">
            {mode === 'reset'
              ? 'Enter your email address to receive a secure password reset link.'
              : 'Your wardrobe, style profile, and saved outfits stay private to your account.'}
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#F0F7F4] border border-[#BCE0CF] text-xs text-[#166534]">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {mode !== 'reset' && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-4 bg-[#141413] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? 'Connecting...' : 'Continue with Google'}
            </button>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#E5E0D8] w-full" />
              <span className="bg-white px-3 text-xs text-[#6B665E] whitespace-nowrap">or with email</span>
              <div className="border-t border-[#E5E0D8] w-full" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#3D3A36]">
                Display Name
              </label>
              <input
                id="auth-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Maya Sharma"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#3D3A36]">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#6B665E] absolute left-3.5 top-3" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-xs font-medium text-[#3D3A36]">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B665E] absolute left-3.5 top-3" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>
              {mode === 'signup' && (
                <p className="text-[11px] text-[#6B665E]">
                  Minimum 8 characters with uppercase, lowercase, and at least 1 number.
                </p>
              )}
            </div>
          )}

          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-confirm" className="block text-xs font-medium text-[#3D3A36]">
                Confirm Password
              </label>
              <input
                id="auth-confirm"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#F3F1ED] border border-[#D9D3C9] text-[#141413] text-sm font-medium rounded-lg hover:bg-[#EAE5DC] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Account'
                : mode === 'reset'
                  ? 'Send Reset Link'
                  : 'Sign In with Email'}
          </button>
        </form>

        <div className="pt-2 border-t border-[#E5E0D8] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C5852]">
          {mode === 'login' && (
            <>
              <button type="button" onClick={() => setMode('signup')} className="hover:text-[#141413] underline cursor-pointer">
                Need an account? Sign up
              </button>
              <button type="button" onClick={() => setMode('reset')} className="hover:text-[#141413] underline cursor-pointer">
                Forgot password?
              </button>
            </>
          )}
          {mode !== 'login' && (
            <button type="button" onClick={() => setMode('login')} className="hover:text-[#141413] underline cursor-pointer">
              Already have an account? Login
            </button>
          )}
        </div>
      </div>

      <div className="text-center text-xs text-[#6B665E]">
        Your personal data is isolated to your account and can be permanently deleted anytime.
      </div>
    </div>
  );
};
