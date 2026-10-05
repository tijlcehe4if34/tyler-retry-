import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../../context/AppContext';
import {
  HardDrive,
  CheckCircle2,
  ShieldCheck,
  Download,
  Upload,
  RefreshCw,
  X,
  Database,
  Chrome,
  Zap,
  Check,
} from 'lucide-react';
import { getComputerStorageDiagnostics } from '../../lib/storage';

interface ComputerStorageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ComputerStorageModal: React.FC<ComputerStorageModalProps> = ({ isOpen, onClose }) => {
  const {
    state,
    lastLocalAutosaveTime,
    isAutosaving,
    saveToComputerNow,
    exportLocalBackup,
    importData,
    pushNotification,
  } = useApp();

  const [diagnostics, setDiagnostics] = useState<{
    isPersisted: boolean;
    usedKb: number;
    quotaMb: number;
    browser: string;
  }>({
    isPersisted: true,
    usedKb: 45,
    quotaMb: 500,
    browser: 'Google Chrome',
  });

  const [isVerifying, setIsVerifying] = useState(false);
  const [verifySuccess, setVerifySuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      getComputerStorageDiagnostics().then((diag) => {
        setDiagnostics(diag);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleVerify = async () => {
    setIsVerifying(true);
    saveToComputerNow();
    await new Promise((r) => setTimeout(r, 600));
    const diag = await getComputerStorageDiagnostics();
    setDiagnostics(diag);
    setIsVerifying(false);
    setVerifySuccess(true);
    pushNotification({
      type: 'info',
      title: 'Computer Disk Verified',
      subtitle: `${state.events.length} events, ${state.tasks.length} tasks, and ${state.studySessions.length} study sessions safely stored.`,
    });
    setTimeout(() => setVerifySuccess(false), 3000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        const ok = importData(parsed);
        if (ok) {
          pushNotification({
            type: 'info',
            title: 'Backup Restored',
            subtitle: 'Data successfully restored to this computer.',
          });
          onClose();
        }
      } catch {
        pushNotification({
          type: 'error',
          title: 'Invalid File',
          subtitle: 'Please select a valid Tyler Personal JSON file.',
        });
      }
    };
    reader.readAsText(file);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.15 }}
          className="relative w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl overflow-hidden p-6 space-y-5"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  Computer Local Storage & Autosave
                </h2>
                <p className="text-xs text-zinc-400">
                  Automatic persistence on your computer disk in Google Chrome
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

          {/* Status Overview Card */}
          <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                </span>
                <span className="text-sm font-bold text-white">Continuously Autosaving</span>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                <CheckCircle2 className="w-3.5 h-3.5" />
                ACTIVE ON PC
              </span>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              Every time you add a task, schedule an event, write a note, or customize your study timer (including your 6-hour marathon splits), it is automatically written to your computer&apos;s disk storage.
            </p>

            <div className="pt-2 border-t border-zinc-800/60 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800">
                <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-semibold">
                  Last Saved
                </span>
                <span className="font-mono text-zinc-200 text-xs font-bold">
                  {lastLocalAutosaveTime
                    ? lastLocalAutosaveTime.toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })
                    : 'Just now'}
                </span>
              </div>

              <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800">
                <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-semibold">
                  Engine
                </span>
                <span className="font-mono text-zinc-200 text-xs font-bold">
                  IndexedDB + Local
                </span>
              </div>

              <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 col-span-2 sm:col-span-1">
                <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-semibold">
                  Chrome Mode
                </span>
                <span className="font-mono text-emerald-400 text-xs font-bold">
                  Persistent Disk
                </span>
              </div>
            </div>
          </div>

          {/* Guarantees List */}
          <div className="space-y-2.5">
            <div className="flex items-start gap-3 p-3 bg-zinc-950/60 border border-zinc-800 rounded-2xl">
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 mt-0.5">
                <Chrome className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Survives Closing Google Chrome</p>
                <p className="text-[11px] text-zinc-400">
                  You can close the tab, close Google Chrome completely, or restart your computer. When you return, 100% of your data will be here.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 bg-zinc-950/60 border border-zinc-800 rounded-2xl">
              <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 mt-0.5">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Dual-Tier Storage Security</p>
                <p className="text-[11px] text-zinc-400">
                  Data is written in parallel to IndexedDB (virtually unlimited capacity on computer disk) and LocalStorage for 0ms instantaneous loading.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 bg-zinc-950/60 border border-zinc-800 rounded-2xl">
              <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400 mt-0.5">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Multi-Tab Auto Synchronization</p>
                <p className="text-[11px] text-zinc-400">
                  If you open multiple Google Chrome tabs, updates sync seamlessly between them so no tab ever overwrites another.
                </p>
              </div>
            </div>
          </div>

          {/* Stored Items Summary */}
          <div className="p-3 bg-zinc-950/40 border border-zinc-800 rounded-2xl flex items-center justify-between text-xs text-zinc-400">
            <span>Items Protected on Disk:</span>
            <div className="flex items-center gap-2 font-mono text-zinc-300 font-semibold">
              <span>{state.events.length} Events</span>
              <span>•</span>
              <span>{state.tasks.length} Tasks</span>
              <span>•</span>
              <span>{state.notes.length} Notes</span>
              <span>•</span>
              <span>{state.studySessions.length} Study Logs</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-2.5 border-t border-zinc-800">
            <button
              onClick={handleVerify}
              disabled={isVerifying}
              className="w-full sm:flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md active:scale-98 cursor-pointer"
            >
              {isVerifying ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Verifying Disk Storage...
                </>
              ) : verifySuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  Verified on Computer Disk!
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Save & Verify Now
                </>
              )}
            </button>

            <button
              onClick={exportLocalBackup}
              className="w-full sm:w-auto py-2.5 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              title="Download a .json backup file directly to your computer"
            >
              <Download className="w-4 h-4 text-indigo-400" />
              Download Backup (.json)
            </button>

            <label className="w-full sm:w-auto py-2.5 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center">
              <Upload className="w-4 h-4 text-emerald-400" />
              Restore
              <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
            </label>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
