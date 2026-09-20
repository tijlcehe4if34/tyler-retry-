import React, { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, X, Check, ShieldCheck, AlertCircle, ExternalLink, Loader2, ArrowRight } from 'lucide-react';
import { sound } from '../../lib/sound';
import { DEFAULT_USER_EMAIL, DEFAULT_USER_PASSWORD } from '../../lib/cloudSync';
import firebaseConfig from '../../../firebase-applet-config.json';

interface EmailAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  signInWithEmailPassword: (email?: string, password?: string) => Promise<any>;
}

export const EmailAuthModal: React.FC<EmailAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  signInWithEmailPassword,
}) => {
  const [email, setEmail] = useState<string>(DEFAULT_USER_EMAIL);
  const [password, setPassword] = useState<string>(DEFAULT_USER_PASSWORD);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConsoleHelpVisible, setIsConsoleHelpVisible] = useState<boolean>(false);

  if (!isOpen) return null;

  const projectId = firebaseConfig.projectId || '';
  const firebaseAuthConsoleUrl = `https://console.firebase.google.com/project/${projectId}/authentication/providers`;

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
      await signInWithEmailPassword(email.trim(), password);
      sound.playLevelUp();
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setErrorMsg(msg);
      if (msg.toLowerCase().includes('not enabled') || msg.toLowerCase().includes('operation-not-allowed')) {
        setIsConsoleHelpVisible(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleUsePreset = () => {
    sound.playClick();
    setEmail(DEFAULT_USER_EMAIL);
    setPassword(DEFAULT_USER_PASSWORD);
    setErrorMsg(null);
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
          className="absolute top-5 right-5 p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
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
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                SECURE CLOUD SYNC
              </span>
            </div>
            <h2 className="text-lg font-bold text-white">Sign In with Email</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Sync your study timetable, IB revision plans, tasks, and streaks in real-time across devices.
            </p>
          </div>
        </div>

        {/* Quick Credentials Info Box */}
        <div className="p-3 bg-zinc-950/80 border border-zinc-800/80 rounded-2xl flex items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] font-bold uppercase text-zinc-400 tracking-wider">Requested Account</div>
            <div className="font-mono text-zinc-200 truncate">{DEFAULT_USER_EMAIL}</div>
          </div>
          <button
            type="button"
            onClick={handleUsePreset}
            className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-[11px] font-semibold transition-colors shrink-0"
          >
            Reset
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

        {/* Sign In Form */}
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
                placeholder="Password"
                className="w-full pl-10 pr-10 py-2.5 bg-zinc-950/90 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-hidden focus:border-indigo-500 transition-colors font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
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
                <span>Signing In...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Sign In / Auto-Register</span>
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
