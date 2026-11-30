import React, { useState } from 'react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  X,
  ShieldCheck,
  AlertCircle,
  ExternalLink,
  Loader2,
  ArrowRight,
  UserPlus,
} from 'lucide-react';
import { sound } from '../../lib/sound';
import { DEFAULT_USER_EMAIL } from '../../lib/cloudSync';
import firebaseConfig from '../../../firebase-applet-config.json';

interface EmailAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  signInWithEmailPassword: (email?: string, password?: string) => Promise<unknown>;
  signUpWithEmailPassword?: (email: string, password: string, displayName?: string) => Promise<unknown>;
  signInWithGoogle?: () => Promise<void>;
}

export const EmailAuthModal: React.FC<EmailAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  signInWithEmailPassword,
  signUpWithEmailPassword,
  signInWithGoogle,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState<string>(DEFAULT_USER_EMAIL);
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConsoleHelpVisible, setIsConsoleHelpVisible] = useState<boolean>(false);

  if (!isOpen) return null;

  const projectId = firebaseConfig.projectId || '';
  const firebaseAuthConsoleUrl = `https://console.firebase.google.com/project/${projectId}/authentication/providers`;

  const handleGoogleSignIn = async () => {
    if (!signInWithGoogle) return;
    setIsLoading(true);
    setErrorMsg(null);
    setIsConsoleHelpVisible(false);
    sound.playClick();

    try {
      await signInWithGoogle();
      sound.playLevelUp();
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMsg('Please provide both email and password.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setIsConsoleHelpVisible(false);
    sound.playClick();

    try {
      if (authMode === 'signup' && signUpWithEmailPassword) {
        await signUpWithEmailPassword(email.trim(), password);
      } else {
        await signInWithEmailPassword(email.trim(), password);
      }
      sound.playLevelUp();
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      const code = (err as { code?: string })?.code || '';
      setErrorMsg(msg);

      if (code === 'auth/email-already-in-use') {
        setAuthMode('signin');
      }
      if (msg.toLowerCase().includes('not enabled') || code === 'auth/operation-not-allowed') {
        setIsConsoleHelpVisible(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
        {/* Close Button */}
        <button
          onClick={() => {
            sound.playClick();
            onClose();
          }}
          className="absolute top-5 right-5 p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          title="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-start gap-3.5 pr-8">
          <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-2xl shrink-0">
            <Mail className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-mono font-bold text-indigo-300 uppercase tracking-wider">
              Secure Cloud Sync
            </span>
            <h2 className="text-lg font-bold text-white">Sign In to Sync Devices</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Sync your study timers, IB revision plans, tasks, and year streaks across devices.
            </p>
          </div>
        </div>

        {/* Google Sign-In Primary Option */}
        {signInWithGoogle && (
          <button
            type="button"
            disabled={isLoading}
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 px-4 bg-white hover:bg-zinc-100 disabled:opacity-50 text-zinc-900 font-bold rounded-xl text-xs flex items-center justify-center gap-2.5 transition-all shadow-sm cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google ({DEFAULT_USER_EMAIL})</span>
          </button>
        )}

        <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          <div className="flex-1 h-px bg-zinc-800" />
          <span>or with email</span>
          <div className="flex-1 h-px bg-zinc-800" />
        </div>

        {/* Mode Tabs: Sign In vs Create Account */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-950 border border-zinc-800 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setAuthMode('signin');
              setErrorMsg(null);
            }}
            className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              authMode === 'signin'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('signup');
              setErrorMsg(null);
            }}
            className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              authMode === 'signup'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Error Alert Banner */}
        {errorMsg && (
          <div className="p-3.5 bg-rose-950/30 border border-rose-500/30 rounded-2xl text-xs text-rose-300 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="font-medium leading-relaxed">{errorMsg}</div>
            </div>
            {isConsoleHelpVisible && (
              <div className="p-3 bg-rose-950/40 rounded-xl space-y-2 border border-rose-500/20 text-[11px]">
                <p className="text-zinc-300 font-semibold">How to enable Email/Password in Firebase Console:</p>
                <ol className="list-decimal list-inside space-y-1 text-zinc-400">
                  <li>Click the link below to open the Sign-in method console.</li>
                  <li>Click <strong className="text-zinc-200">Email/Password</strong> provider.</li>
                  <li>Toggle the first switch <strong className="text-emerald-400">Enable</strong> to ON.</li>
                  <li>Click <strong className="text-zinc-200">Save</strong>.</li>
                </ol>
                <a
                  href={firebaseAuthConsoleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-indigo-400 hover:text-indigo-300 font-bold underline mt-1"
                >
                  Open Firebase Sign-in Providers <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* Sign In / Create Account Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-300 flex items-center justify-between">
              <span>Email Address</span>
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 bg-zinc-950/90 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-hidden focus:border-indigo-500 transition-colors font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-300 flex items-center justify-between">
              <span>Password</span>
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full pl-10 pr-10 py-2.5 bg-zinc-950/90 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-hidden focus:border-indigo-500 transition-colors font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md active:scale-98 cursor-pointer mt-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{authMode === 'signup' ? 'Creating Account...' : 'Signing In...'}</span>
              </>
            ) : authMode === 'signup' ? (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Create Account</span>
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Sign In</span>
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </>
            )}
          </button>
        </form>

        <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-center text-[11px] text-zinc-500 gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Cross-device database connection enabled</span>
        </div>
      </div>
    </div>
  );
};
