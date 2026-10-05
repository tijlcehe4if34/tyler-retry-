import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../../context/AppContext';
import {
  Cloud,
  CloudCheck,
  RefreshCw,
  LogOut,
  X,
  ShieldCheck,
  Zap,
  Calendar,
  CheckCircle2,
  Smartphone,
  Laptop,
  Mail,
  HardDrive,
  Download,
} from 'lucide-react';
import { DEFAULT_USER_EMAIL } from '../../lib/cloudSync';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({ isOpen, onClose }) => {
  const {
    currentUser,
    syncStatus,
    lastSyncTime,
    signInWithEmailPassword,
    signOutUser,
    flushCloudSync,
    setIsAuthModalOpen,
    lastLocalAutosaveTime,
    isAutosaving,
    saveToComputerNow,
    exportLocalBackup,
  } = useApp();

  const [isManualSyncing, setIsManualSyncing] = useState(false);

  if (!isOpen) return null;

  const handleManualSync = async () => {
    setIsManualSyncing(true);
    try {
      await flushCloudSync();
      setTimeout(() => setIsManualSyncing(false), 600);
    } catch {
      setIsManualSyncing(false);
    }
  };

  const formattedTime = lastSyncTime
    ? lastSyncTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Just now';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.15 }}
          className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl overflow-hidden p-6 space-y-5"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                <Cloud className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  Cloud Sync & Devices
                </h2>
                <p className="text-xs text-zinc-400">
                  Firebase Cloud persistence & cross-device backup
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-zinc-400 hover:text-white rounded-xl hover:bg-zinc-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Account Status Card */}
          {currentUser ? (
            <div className="p-4 bg-zinc-950/80 border border-zinc-800 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {currentUser.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt={currentUser.displayName || 'User'}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full border border-zinc-700 object-cover"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-white">
                      {(currentUser.displayName || currentUser.email || 'U')[0].toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      {currentUser.displayName || 'Tyler'}
                    </h4>
                    <p className="text-xs text-zinc-400 font-mono truncate max-w-[200px]">
                      {currentUser.email}
                    </p>
                  </div>
                </div>

                {/* Status Badge */}
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold font-mono border ${
                    syncStatus === 'syncing' || isManualSyncing
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                      : syncStatus === 'error'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      syncStatus === 'syncing' || isManualSyncing
                        ? 'bg-amber-400 animate-pulse'
                        : syncStatus === 'error'
                        ? 'bg-rose-400'
                        : 'bg-emerald-400'
                    }`}
                  />
                  {syncStatus === 'syncing' || isManualSyncing
                    ? 'Syncing...'
                    : syncStatus === 'error'
                    ? 'Sync Warning'
                    : 'Synced'}
                </span>
              </div>

              <div className="pt-2 border-t border-zinc-800/60 flex items-center justify-between text-xs text-zinc-400">
                <span>Last Cloud Update:</span>
                <span className="font-mono text-zinc-300">{formattedTime}</span>
              </div>
            </div>
          ) : (
            <div className="p-4 bg-indigo-950/20 border border-indigo-500/30 rounded-2xl space-y-3">
              <div className="flex items-center gap-2 text-indigo-300 font-bold text-sm">
                <ShieldCheck className="w-4 h-4 text-indigo-400" />
                Sign in to sync across all your devices
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Log in on your phone, laptop, or tablet. Any change you make will automatically save to Firestore and update in real-time on your other screens.
              </p>
              <button
                onClick={() => {
                  onClose();
                  setIsAuthModalOpen(true);
                }}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md active:scale-98 cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                Sign In with Email ({DEFAULT_USER_EMAIL})
              </button>
            </div>
          )}

          {/* Computer Local Storage Autosave Card */}
          <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <HardDrive className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    Autosaved to Your Computer
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      ACTIVE
                    </span>
                  </h4>
                  <p className="text-[11px] text-zinc-400">
                    {lastLocalAutosaveTime
                      ? `Last saved at ${lastLocalAutosaveTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                      : 'Continuously autosaving on this device'}
                  </p>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Every event, customized timer (including 6-hour splits), task, and checklist is automatically saved to your computer&apos;s persistent disk (IndexedDB &amp; LocalStorage). All your data stays intact when you close Google Chrome or shut down.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={saveToComputerNow}
                disabled={isAutosaving}
                className="flex-1 py-1.5 px-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                {isAutosaving ? 'Saving...' : 'Save to Computer Now'}
              </button>
              <button
                onClick={exportLocalBackup}
                className="py-1.5 px-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-xs font-semibold text-zinc-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                title="Download JSON backup file to your computer"
              >
                <Download className="w-3.5 h-3.5 text-indigo-400" />
                Export Backup
              </button>
            </div>
          </div>

          {/* Feature Pillars */}
          <div className="space-y-2.5">
            <div className="flex items-start gap-3 p-3 bg-zinc-950/50 border border-zinc-800/80 rounded-2xl">
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 mt-0.5">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Instant Typing, No Delay</p>
                <p className="text-[11px] text-zinc-400">
                  Input states are saved instantly and optimistically. Firestore writes are debounced in the background with 0 UI lag.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 bg-zinc-950/50 border border-zinc-800/80 rounded-2xl">
              <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 mt-0.5">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Checklist-to-Calendar Automation</p>
                <p className="text-[11px] text-zinc-400">
                  Checking items off in your custom routines and checklists automatically syncs and updates your daily schedule calendar.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 bg-zinc-950/50 border border-zinc-800/80 rounded-2xl">
              <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400 mt-0.5">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Phone & Desktop Continuity</p>
                <p className="text-[11px] text-zinc-400">
                  Real-time Firestore listeners keep your tasks, XP, IB subjects, and study timers synchronized everywhere.
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-between gap-3 border-t border-zinc-800">
            {currentUser ? (
              <>
                <button
                  onClick={signOutUser}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-rose-400 bg-zinc-950 hover:bg-rose-500/10 border border-zinc-800 transition-colors flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>

                <button
                  onClick={handleManualSync}
                  disabled={isManualSyncing}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md active:scale-95"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isManualSyncing ? 'animate-spin' : ''}`}
                  />
                  {isManualSyncing ? 'Syncing...' : 'Sync Now'}
                </button>
              </>
            ) : (
              <button
                onClick={onClose}
                className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-xs font-bold transition-colors"
              >
                Close
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
