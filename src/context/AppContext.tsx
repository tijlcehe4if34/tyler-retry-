import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  AppState,
  CalendarEvent,
  CustomChecklist,
  GameItem,
  PriorityLevel,
  RedeemedReward,
  ReminderItem,
  RewardItem,
  StudySession,
  StudyBlock,
  GamingSession,
  Subject,
  Task,
  ChecklistItem,
  AppSettings,
  GamifiedNotification,
  GamifiedNotificationType,
  TaskStatus,
  StudyNote,
  JournalEntry,
  MicroHabit,
  Quiz,
  QuizQuestion,
  QuizAttempt,
  StudyPlan,
  StudyGoal,
  JarvisLogItem,
  JarvisConfirmation,
} from '../types';
import {
  calculateLevel,
  loadAppState,
  saveAppState,
  getInitialState,
  DEFAULT_ACHIEVEMENTS,
  STUDY_TIMER_STORAGE_KEY,
  requestPersistentBrowserStorage,
  getLastAutosaveTimestamp,
  exportDataAsJSON,
  loadFromComputerIndexedDB,
  saveStudyTimerToComputerIndexedDB,
  loadStudyTimerFromComputerIndexedDB,
  getComputerStorageDiagnostics,
} from '../lib/storage';
import { getTodayString, addDays, formatMinutes, parseISODate } from '../lib/dateUtils';
import { sound } from '../lib/sound';
import { fireConfetti, fireSuperConfetti } from '../lib/confetti';
import { speechEngine, VoiceOption } from '../lib/speechEngine';
import { notificationManager, NotificationPermissionState } from '../lib/notificationManager';
import { computeExamStudyPriorities, ExamStudyAnalysis } from '../lib/examStudyPlanner';
import { cloudSync, SyncStatus, DEFAULT_USER_EMAIL } from '../lib/cloudSync';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebase';

export interface StudyTimerState {
  isActive: boolean;
  secondsRemaining: number;
  initialDurationSeconds: number;
  selectedSubjectId: string;
  sessionNotes: string;
  presetMinutes: number;
  isCustomMode: boolean;
  customMinutesInput: number;

  // Open Stopwatch Mode (count up for any subject or general activity)
  stopwatchElapsedSeconds: number;
  starredSubjectIds: string[];

  // Multi-block & Split Marathon Session
  sessionMode: 'single' | 'split' | 'stopwatch';
  blocks: StudyBlock[];
  currentBlockIndex: number;
  autoAdvanceBlocks: boolean;
  totalSessionInitialSeconds: number;
  totalSessionSecondsRemaining: number;
}

interface AppContextType {
  state: AppState;
  levelInfo: {
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    progressPercent: number;
  };
  todayTasks: Task[];
  upcomingEvents: CalendarEvent[];
  todayStudyMinutes: number;
  todayGamingMinutes: number;
  completedTasksCountToday: number;
  discordFreeDaysCount: number;
  isDiscordFreeToday: boolean;
  isGtecDiscordDayToday: boolean;
  gtecDiscordDatesCount: number;
  
  // Gamified Notifications & Level Up Modal
  notifications: GamifiedNotification[];
  dismissNotification: (id: string) => void;
  pushNotification: (notif: Omit<GamifiedNotification, 'id' | 'timestamp'>) => void;
  levelUpModal: { isOpen: boolean; level: number };
  closeLevelUpModal: () => void;

  // Focus Mode
  isFocusMode: boolean;
  toggleFocusMode: (explicitVal?: boolean) => void;
  setFocusMode: (val: boolean) => void;

  // Global Study Timer State & Controls
  studyTimer: StudyTimerState;
  startStudyTimer: () => void;
  pauseStudyTimer: () => void;
  resetStudyTimer: () => void;
  setStudyTimerDuration: (minutes: number, isCustom?: boolean) => void;
  setStudySubjectId: (id: string) => void;
  setStudySessionNotes: (notes: string) => void;
  setCustomMinutesInput: (mins: number) => void;
  finishStudySessionEarly: () => void;
  completeStudySession: () => void;

  // Split Session, Stopwatch & Multi-Block Controls
  setSessionMode: (mode: 'single' | 'split' | 'stopwatch') => void;
  toggleStarSubject: (subjectId: string) => void;
  setStudyBlocks: (blocks: StudyBlock[]) => void;
  addStudyBlock: (block?: Partial<StudyBlock>) => void;
  updateStudyBlock: (id: string, updates: Partial<StudyBlock>) => void;
  removeStudyBlock: (id: string) => void;
  setCurrentBlockIndex: (index: number) => void;
  skipToNextBlock: () => void;
  setAutoAdvanceBlocks: (auto: boolean) => void;
  applySplitPreset: (presetType: 'tyler_6h' | 'marathon_4h' | 'power_3h' | 'even_split', totalHours?: number) => void;
  
  // Task Actions
  addTask: (task: Omit<Task, 'id' | 'createdAt'>) => Task;
  updateTask: (id: string, updates: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  toggleTaskComplete: (id: string) => void;
  clearCompletedTasks: () => void;
  updateTaskStatus: (id: string, status: TaskStatus) => void;

  // Study Notes Actions
  addNote: (note: Omit<StudyNote, 'id' | 'createdAt' | 'updatedAt'>) => StudyNote;
  updateNote: (id: string, updates: Partial<StudyNote>) => void;
  deleteNote: (id: string) => void;

  // Daily Journal Actions
  addJournalEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>) => JournalEntry;
  updateJournalEntry: (id: string, updates: Partial<JournalEntry>) => void;
  deleteJournalEntry: (id: string) => void;

  // Daily Micro-Habits Actions
  addMicroHabit: (habit: Omit<MicroHabit, 'id' | 'createdAt' | 'completedDates'>) => MicroHabit;
  updateMicroHabit: (id: string, updates: Partial<MicroHabit>) => void;
  deleteMicroHabit: (id: string) => void;
  toggleMicroHabit: (id: string, dateStr?: string) => void;

  // Quiz Actions
  addQuiz: (quiz: Omit<Quiz, 'id' | 'createdAt'>) => Quiz;
  deleteQuiz: (id: string) => void;
  recordQuizAttempt: (attempt: Omit<QuizAttempt, 'id' | 'timestamp'>) => void;

  // Study Plan Actions
  addStudyPlan: (plan: Omit<StudyPlan, 'id' | 'createdAt'>) => StudyPlan;
  deleteStudyPlan: (id: string) => void;
  togglePlanSessionComplete: (planId: string, sessionId: string) => void;

  // Study Goal Actions
  addGoal: (goal: Omit<StudyGoal, 'id'>) => StudyGoal;
  updateGoal: (id: string, updates: Partial<StudyGoal>) => void;
  deleteGoal: (id: string) => void;
  incrementGoalProgress: (id: string, minutes: number) => void;

  // Navigation Trigger
  targetNavTab: string | null;
  setTargetNavTab: (tab: string | null) => void;

  // JARVIS AI System
  isJarvisOpen: boolean;
  setIsJarvisOpen: (open: boolean) => void;
  isJarvisListening: boolean;
  isJarvisProcessing: boolean;
  isJarvisSpeaking: boolean;
  jarvisTranscript: string;
  jarvisResponse: string;
  jarvisConfirmation: JarvisConfirmation;
  startJarvisListening: () => void;
  stopJarvisListening: () => void;
  submitJarvisCommand: (command: string, isVoice?: boolean) => Promise<{ reply: string; actionCount: number }>;
  confirmJarvisAction: () => void;
  cancelJarvisAction: () => void;
  speakJarvisText: (text: string) => void;
  stopJarvisSpeaking: () => void;

  // Calendar Event Actions
  addEvent: (event: Omit<CalendarEvent, 'id'>) => CalendarEvent;
  updateEvent: (id: string, updates: Partial<CalendarEvent>) => void;
  deleteEvent: (id: string) => void;

  // Subject Actions
  addSubject: (subject: Omit<Subject, 'id'>) => void;
  updateSubject: (id: string, updates: Partial<Subject>) => void;
  deleteSubject: (id: string) => void;

  // Game Actions
  addGame: (game: Omit<GameItem, 'id'>) => void;
  updateGame: (id: string, updates: Partial<GameItem>) => void;
  deleteGame: (id: string) => void;

  // Session Trackers
  addStudySession: (session: Omit<StudySession, 'id' | 'timestamp'>) => void;
  deleteStudySession: (id: string) => void;
  addGamingSession: (session: Omit<GamingSession, 'id' | 'timestamp'>) => void;

  // Checklist Actions
  addCustomChecklist: (checklist: Omit<CustomChecklist, 'id'>) => void;
  updateCustomChecklist: (id: string, updates: Partial<CustomChecklist>) => void;
  deleteCustomChecklist: (id: string) => void;
  toggleChecklistItem: (checklistId: string, itemId: string) => void;
  addChecklistItem: (checklistId: string, text: string) => void;
  deleteChecklistItem: (checklistId: string, itemId: string) => void;
  resetChecklist: (checklistId: string) => void;

  // Reward Shop Actions
  addReward: (reward: Omit<RewardItem, 'id'>) => void;
  updateReward: (id: string, updates: Partial<RewardItem>) => void;
  deleteReward: (id: string) => void;
  redeemReward: (rewardId: string) => boolean;

  // Discord Break & GTEC Actions
  toggleDiscordCheckIn: (dateStr: string) => void;
  addDiscordReflection: (text: string) => void;
  toggleGtecWeekday: (weekday: number) => void;
  toggleGtecDate: (dateStr: string, note?: string) => void;

  // Reminder Actions
  addReminder: (reminder: Omit<ReminderItem, 'id'>) => void;
  updateReminder: (id: string, updates: Partial<ReminderItem>) => void;
  deleteReminder: (id: string) => void;

  // Cloud Sync & Cross-Device Persistence
  currentUser: User | null;
  syncStatus: SyncStatus;
  lastSyncTime: Date | null;
  signInWithEmailPassword: (email?: string, password?: string) => Promise<User>;
  signUpWithEmailPassword: (email: string, password: string, displayName?: string) => Promise<User>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  flushCloudSync: () => Promise<void>;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  isDomainAuthModalOpen: boolean;
  setIsDomainAuthModalOpen: (open: boolean) => void;

  // Voice Clarity & Notification Management & Exam Study Alerts
  notificationPermission: NotificationPermissionState;
  requestNotificationPermission: () => Promise<boolean>;
  testEventNotification: () => void;
  examStudyAnalysis: ExamStudyAnalysis;
  startStudyForSubject: (subjectId: string, durationMinutes?: number, autoStart?: boolean) => void;
  triggerExamStudyReminderNow: () => void;
  snoozeExamStudyReminder: (minutes?: number) => void;
  testJarvisVoice: (sampleText?: string) => void;
  getAvailableVoices: () => VoiceOption[];
  setJarvisVoice: (voiceURI: string) => void;
  setJarvisCadence: (rate: number, pitch: number) => void;

  // Local Computer Autosave & Persistence
  lastLocalAutosaveTime: Date | null;
  isAutosaving: boolean;
  saveToComputerNow: () => void;
  exportLocalBackup: () => void;

  // Settings & XP Actions
  awardXp: (amount: number, reason: string) => void;
  maintainStreak: (reason?: string) => void;
  breakStreak: (reason?: string) => void;
  updateSettings: (newSettings: any) => void;
  resetAllData: () => void;
  importData: (imported: AppState) => boolean;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [notifications, setNotifications] = useState<GamifiedNotification[]>([]);
  const [levelUpModal, setLevelUpModal] = useState<{ isOpen: boolean; level: number }>({
    isOpen: false,
    level: 1,
  });

  // Focus Mode State
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);

  // Cloud Sync & Cross-Device Persistence State
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const directUser = cloudSync.getCurrentUser();
    if (directUser) return directUser;
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('tyler_cached_user');
        if (cached) {
          return JSON.parse(cached) as User;
        }
      } catch {}
    }
    return null;
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isDomainAuthModalOpen, setIsDomainAuthModalOpen] = useState<boolean>(false);

  // Keep stateRef in sync for pageunload / pagehide handlers
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  // Listen directly to Firebase Auth state changes
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          localStorage.setItem(
            'tyler_cached_user',
            JSON.stringify({
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
              photoURL: user.photoURL,
            })
          );
        } catch {}
      } else {
        try {
          localStorage.removeItem('tyler_cached_user');
        } catch {}
      }
    });
    return () => unsubscribeAuth();
  }, []);

  // Note: Firebase browserLocalPersistence + onAuthStateChanged automatically restores existing sessions on boot.

  // External Navigation Trigger
  const [targetNavTab, setTargetNavTab] = useState<string | null>(null);

  // Notification Permissions State
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionState>(
    () => notificationManager.getPermissionStatus()
  );

  // JARVIS State
  const [isJarvisOpen, setIsJarvisOpen] = useState<boolean>(false);
  const [isJarvisListening, setIsJarvisListening] = useState<boolean>(false);
  const [isJarvisProcessing, setIsJarvisProcessing] = useState<boolean>(false);
  const [isJarvisSpeaking, setIsJarvisSpeaking] = useState<boolean>(false);
  const [jarvisTranscript, setJarvisTranscript] = useState<string>('');
  const [jarvisResponse, setJarvisResponse] = useState<string>(
    'Good day, Tyler. How may I assist your productivity or studies today?'
  );
  const [jarvisConfirmation, setJarvisConfirmation] = useState<JarvisConfirmation>({
    isOpen: false,
    title: '',
    message: '',
    actionType: '',
    pendingActions: [],
  });

  // Local Autosave Indicator State
  const [lastLocalAutosaveTime, setLastLocalAutosaveTime] = useState<Date | null>(() => new Date(getLastAutosaveTimestamp()));
  const [isAutosaving, setIsAutosaving] = useState<boolean>(false);

  // Default Multi-Block Session (3h Design + 2h Math AI + 1h English)
  const DEFAULT_SPLIT_BLOCKS: StudyBlock[] = useMemo(() => [
    { id: 'blk_def_1', subjectId: 'sub_design', durationMinutes: 180, notes: 'Design Technology: CAD, IA & Prototyping (3h)' },
    { id: 'blk_def_2', subjectId: 'sub_math', durationMinutes: 120, notes: 'Mathematics AI: Calculus & Statistics exercises (2h)' },
    { id: 'blk_def_3', subjectId: 'sub_english', durationMinutes: 60, notes: 'English A: Paper 1 & Comparative Review (1h)' },
  ], []);

  // Global Study Timer State - loaded from computer's localStorage to preserve custom 6h split & stopwatch configuration
  const [studyTimer, setStudyTimer] = useState<StudyTimerState>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STUDY_TIMER_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            stopwatchElapsedSeconds: 0,
            starredSubjectIds: ['sub_design', 'sub_math'],
            ...parsed,
            isActive: false, // ensure paused when reopened
          };
        }
      } catch (e) {
        console.warn('Could not parse local study timer config:', e);
      }
    }
    const totalSecs = (180 + 120 + 60) * 60;
    return {
      isActive: false,
      secondsRemaining: 25 * 60,
      initialDurationSeconds: 25 * 60,
      selectedSubjectId: state.subjects[0]?.id || 'sub_design',
      sessionNotes: '',
      presetMinutes: 25,
      isCustomMode: false,
      customMinutesInput: 45,
      stopwatchElapsedSeconds: 0,
      starredSubjectIds: ['sub_design', 'sub_math'],

      sessionMode: 'single',
      blocks: [
        { id: 'blk_def_1', subjectId: 'sub_design', durationMinutes: 180, notes: 'Design Technology: CAD, IA & Prototyping (3h)' },
        { id: 'blk_def_2', subjectId: 'sub_math', durationMinutes: 120, notes: 'Mathematics AI: Calculus & Statistics exercises (2h)' },
        { id: 'blk_def_3', subjectId: 'sub_english', durationMinutes: 60, notes: 'English A: Paper 1 & Comparative Review (1h)' },
      ],
      currentBlockIndex: 0,
      autoAdvanceBlocks: true,
      totalSessionInitialSeconds: totalSecs,
      totalSessionSecondsRemaining: totalSecs,
    };
  });

  const studyTimerRef = useRef<StudyTimerState>(studyTimer);
  studyTimerRef.current = studyTimer;

  // 1. Asynchronously check computer IndexedDB for newer snapshot or if browser refreshed
  useEffect(() => {
    loadFromComputerIndexedDB().then((idbState) => {
      if (idbState && idbState.updatedAt) {
        setState((current) => {
          const currentUpdated = current.updatedAt || 0;
          if (idbState.updatedAt > currentUpdated) {
            console.log('✓ Hydrated newer state from computer disk (IndexedDB)');
            return idbState;
          }
          return current;
        });
      }
    });

    loadStudyTimerFromComputerIndexedDB().then((idbTimer) => {
      if (idbTimer) {
        setStudyTimer((prev) => ({
          ...prev,
          ...idbTimer,
          isActive: false,
        }));
      }
    });
  }, []);

  // 2. Real-time Cross-tab synchronization in Google Chrome
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    try {
      const channel = new BroadcastChannel('tyler_personal_computer_sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'LOCAL_AUTOSAVE') {
          const latestState = loadAppState();
          if (latestState.updatedAt && (!stateRef.current.updatedAt || latestState.updatedAt > stateRef.current.updatedAt)) {
            setState(latestState);
            setLastLocalAutosaveTime(new Date());
          }
        }
      };
      return () => {
        channel.close();
      };
    } catch {}
  }, []);

  // Persist study timer configuration to computer whenever changed
  useEffect(() => {
    const serializedTimer = {
      ...studyTimer,
      isActive: false, // always resume paused upon reload
    };
    try {
      localStorage.setItem(STUDY_TIMER_STORAGE_KEY, JSON.stringify(serializedTimer));
    } catch (e) {
      console.error('Error saving study timer to localStorage:', e);
    }
    saveStudyTimerToComputerIndexedDB(serializedTimer).catch(() => {});
  }, [studyTimer]);

  // Request browser persistent storage on computer startup so browser won't evict data
  useEffect(() => {
    requestPersistentBrowserStorage().then((persisted) => {
      if (persisted) {
        console.log('✓ Persistent browser storage granted on this computer.');
      }
    });
  }, []);

  // Keep selectedSubjectId aligned if subjects change and subject was removed (allow 'sub_general' for Any Subject)
  useEffect(() => {
    if (
      studyTimer.selectedSubjectId !== 'sub_general' &&
      !state.subjects.some((s) => s.id === studyTimer.selectedSubjectId) &&
      state.subjects.length > 0
    ) {
      setStudyTimer((prev) => ({ ...prev, selectedSubjectId: state.subjects[0].id }));
    }
  }, [state.subjects, studyTimer.selectedSubjectId]);

  // Persist state to local storage synchronously & schedule Firestore sync
  useEffect(() => {
    sound.enabled = state.settings.appearance.soundEnabled;

    setIsAutosaving(true);
    // Immediately save state to localStorage and IndexedDB so closing Google Chrome NEVER loses data!
    saveAppState(state);
    setLastLocalAutosaveTime(new Date());

    const timer = setTimeout(() => {
      setIsAutosaving(false);
    }, 450);

    // Debounced schedule save to Firebase Firestore
    cloudSync.scheduleSave(state);

    return () => clearTimeout(timer);
  }, [state]);

  // Flush on page unload / pagehide / visibilitychange / freeze to prevent any data loss when closing Chrome
  useEffect(() => {
    const handleFlush = () => {
      saveAppState(stateRef.current);
      try {
        localStorage.setItem(
          STUDY_TIMER_STORAGE_KEY,
          JSON.stringify({
            ...studyTimerRef.current,
            isActive: false,
          })
        );
      } catch {}
      saveStudyTimerToComputerIndexedDB({
        ...studyTimerRef.current,
        isActive: false,
      }).catch(() => {});
      cloudSync.flushPendingSave();
    };

    window.addEventListener('beforeunload', handleFlush);
    window.addEventListener('pagehide', handleFlush);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleFlush();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('freeze', handleFlush);

    return () => {
      window.removeEventListener('beforeunload', handleFlush);
      window.removeEventListener('pagehide', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('freeze', handleFlush);
    };
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const pushNotification = useCallback(
    (notif: Omit<GamifiedNotification, 'id' | 'timestamp'>) => {
      const id = 'notif_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
      const duration = notif.duration || 4500;
      const newNotif: GamifiedNotification = {
        ...notif,
        id,
        timestamp: Date.now(),
        duration,
      };

      setNotifications((prev) => [newNotif, ...prev.slice(0, 3)]); // Keep max 4 visible

      setTimeout(() => {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      }, duration);
    },
    []
  );

  const closeLevelUpModal = useCallback(() => {
    setLevelUpModal({ isOpen: false, level: 1 });
  }, []);

  // Register Cloud Sync Real-time callbacks (cross-device sync)
  useEffect(() => {
    cloudSync.registerCallbacks({
      onAuthUserChanged: (user) => {
        setCurrentUser(user);
        if (user) {
          try {
            localStorage.setItem(
              'tyler_cached_user',
              JSON.stringify({
                uid: user.uid,
                email: user.email,
                displayName: user.displayName,
                photoURL: user.photoURL,
              })
            );
          } catch {}
        } else {
          try {
            localStorage.removeItem('tyler_cached_user');
          } catch {}
        }
      },
      onRemoteStateReceived: (remoteState) => {
        setState((prev) => {
          const localUpdated = prev.updatedAt || 0;
          const remoteUpdated = remoteState.updatedAt || 0;

          // If local machine state is strictly newer than what came from cloud,
          // KEEP our local state and immediately push local state to cloud!
          if (localUpdated > remoteUpdated && localUpdated - remoteUpdated > 1000) {
            console.log('Local computer state is newer than cloud. Preserving local autosave.');
            cloudSync.saveImmediate(prev);
            return prev;
          }

          // Merge events smartly:
          // Keep all remote events, but ALSO preserve any local events created on this device!
          const remoteEvents = Array.isArray(remoteState.events) ? remoteState.events : [];
          const localEvents = Array.isArray(prev.events) ? prev.events : [];
          const remoteEventIds = new Set(remoteEvents.map((e) => e.id));
          const mergedEvents = [...remoteEvents];
          for (const localEv of localEvents) {
            if (!remoteEventIds.has(localEv.id)) {
              mergedEvents.push(localEv);
            }
          }

          // Same for tasks
          const remoteTasks = Array.isArray(remoteState.tasks) ? remoteState.tasks : [];
          const localTasks = Array.isArray(prev.tasks) ? prev.tasks : [];
          const remoteTaskIds = new Set(remoteTasks.map((t) => t.id));
          const mergedTasks = [...remoteTasks];
          for (const localTask of localTasks) {
            if (!remoteTaskIds.has(localTask.id)) {
              mergedTasks.push(localTask);
            }
          }

          // Non-destructive merge for study sessions
          const remoteSessions = Array.isArray(remoteState.studySessions) ? remoteState.studySessions : [];
          const localSessions = Array.isArray(prev.studySessions) ? prev.studySessions : [];
          const remoteSessionIds = new Set(remoteSessions.map((s) => s.id));
          const mergedSessions = [...remoteSessions];
          for (const localSess of localSessions) {
            if (!remoteSessionIds.has(localSess.id)) {
              mergedSessions.push(localSess);
            }
          }

          // Non-destructive merge for study notes
          const remoteNotes = Array.isArray(remoteState.notes) ? remoteState.notes : [];
          const localNotes = Array.isArray(prev.notes) ? prev.notes : [];
          const remoteNoteIds = new Set(remoteNotes.map((n) => n.id));
          const mergedNotes = [...remoteNotes];
          for (const localNote of localNotes) {
            if (!remoteNoteIds.has(localNote.id)) {
              mergedNotes.push(localNote);
            }
          }

          // Non-destructive merge for custom checklists
          const remoteChecklists = Array.isArray(remoteState.customChecklists) ? remoteState.customChecklists : [];
          const localChecklists = Array.isArray(prev.customChecklists) ? prev.customChecklists : [];
          const remoteChecklistIds = new Set(remoteChecklists.map((c) => c.id));
          const mergedChecklists = [...remoteChecklists];
          for (const localChk of localChecklists) {
            if (!remoteChecklistIds.has(localChk.id)) {
              mergedChecklists.push(localChk);
            }
          }

          // Non-destructive merge for reminders
          const remoteReminders = Array.isArray(remoteState.reminders) ? remoteState.reminders : [];
          const localReminders = Array.isArray(prev.reminders) ? prev.reminders : [];
          const remoteReminderIds = new Set(remoteReminders.map((r) => r.id));
          const mergedReminders = [...remoteReminders];
          for (const localRem of localReminders) {
            if (!remoteReminderIds.has(localRem.id)) {
              mergedReminders.push(localRem);
            }
          }

          // Non-destructive merge for goals
          const remoteGoals = Array.isArray(remoteState.goals) ? remoteState.goals : [];
          const localGoals = Array.isArray(prev.goals) ? prev.goals : [];
          const remoteGoalIds = new Set(remoteGoals.map((g) => g.id));
          const mergedGoals = [...remoteGoals];
          for (const localGoal of localGoals) {
            if (!remoteGoalIds.has(localGoal.id)) {
              mergedGoals.push(localGoal);
            }
          }

          // Non-destructive merge for quizzes
          const remoteQuizzes = Array.isArray(remoteState.quizzes) ? remoteState.quizzes : [];
          const localQuizzes = Array.isArray(prev.quizzes) ? prev.quizzes : [];
          const remoteQuizIds = new Set(remoteQuizzes.map((q) => q.id));
          const mergedQuizzes = [...remoteQuizzes];
          for (const localQuiz of localQuizzes) {
            if (!remoteQuizIds.has(localQuiz.id)) {
              mergedQuizzes.push(localQuiz);
            }
          }

          // Non-destructive merge for journal entries (keep newer updatedAt per ID)
          const remoteJournal = Array.isArray(remoteState.journalEntries) ? remoteState.journalEntries : [];
          const localJournal = Array.isArray(prev.journalEntries) ? prev.journalEntries : [];
          const journalMap = new Map<string, JournalEntry>();
          for (const entry of remoteJournal) {
            journalMap.set(entry.id, entry);
          }
          for (const localEntry of localJournal) {
            const existingRemote = journalMap.get(localEntry.id);
            if (!existingRemote || (localEntry.updatedAt || 0) > (existingRemote.updatedAt || 0)) {
              journalMap.set(localEntry.id, localEntry);
            }
          }
          const mergedJournal = Array.from(journalMap.values()).sort(
            (a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || 0) - (a.updatedAt || 0)
          );

          // Non-destructive merge for micro-habits
          const remoteHabits = Array.isArray(remoteState.microHabits) ? remoteState.microHabits : [];
          const localHabits = Array.isArray(prev.microHabits) ? prev.microHabits : [];
          const habitMap = new Map<string, MicroHabit>();
          for (const h of remoteHabits) {
            habitMap.set(h.id, h);
          }
          for (const lh of localHabits) {
            const existingRemote = habitMap.get(lh.id);
            if (!existingRemote) {
              habitMap.set(lh.id, lh);
            } else {
              habitMap.set(lh.id, {
                ...existingRemote,
                ...lh,
                completedDates: Array.from(
                  new Set([...(existingRemote.completedDates || []), ...(lh.completedDates || [])])
                ),
              });
            }
          }
          const mergedHabits = Array.from(habitMap.values());

          const resolvedState: AppState = {
            ...prev,
            ...remoteState,
            events: mergedEvents.length > 0 ? mergedEvents : localEvents,
            tasks: mergedTasks.length > 0 ? mergedTasks : localTasks,
            studySessions: mergedSessions.length > 0 ? mergedSessions : localSessions,
            notes: mergedNotes.length > 0 ? mergedNotes : localNotes,
            journalEntries: mergedJournal,
            microHabits: mergedHabits,
            customChecklists: mergedChecklists.length > 0 ? mergedChecklists : localChecklists,
            reminders: mergedReminders.length > 0 ? mergedReminders : localReminders,
            goals: mergedGoals.length > 0 ? mergedGoals : localGoals,
            quizzes: mergedQuizzes.length > 0 ? mergedQuizzes : localQuizzes,
            subjects: remoteState.subjects && remoteState.subjects.length > 0 ? remoteState.subjects : prev.subjects,
            games: remoteState.games && remoteState.games.length > 0 ? remoteState.games : prev.games,
            gamingSessions: remoteState.gamingSessions || prev.gamingSessions,
            rewards: remoteState.rewards || prev.rewards,
            redeemedRewards: remoteState.redeemedRewards || prev.redeemedRewards,
            achievements: remoteState.achievements || prev.achievements,
            studyPlans: remoteState.studyPlans || prev.studyPlans,
            discordBreak: {
              ...prev.discordBreak,
              ...(remoteState.discordBreak || {}),
              gtecWeekdays:
                (remoteState.discordBreak?.gtecWeekdays?.length || 0) > 0
                  ? remoteState.discordBreak.gtecWeekdays
                  : prev.discordBreak.gtecWeekdays || [],
              gtecDates: {
                ...(prev.discordBreak.gtecDates || {}),
                ...(remoteState.discordBreak?.gtecDates || {}),
              },
              gtecLogs:
                (remoteState.discordBreak?.gtecLogs?.length || 0) >= (prev.discordBreak.gtecLogs?.length || 0)
                  ? remoteState.discordBreak?.gtecLogs || []
                  : prev.discordBreak.gtecLogs || [],
            },
            seededExams2027: Boolean(prev.seededExams2027 || remoteState.seededExams2027),
            currentXP: Math.max(prev.currentXP || 0, remoteState.currentXP || 0),
            totalXpEarned: Math.max(prev.totalXpEarned || 0, remoteState.totalXpEarned || 0),
            streakCount:
              (remoteState.streakUpdatedAt || 0) > (prev.streakUpdatedAt || 0)
                ? (remoteState.streakCount ?? prev.streakCount)
                : (prev.streakUpdatedAt || 0) > (remoteState.streakUpdatedAt || 0)
                ? prev.streakCount
                : (remoteState.streakCount ?? prev.streakCount),
            bestStreak: Math.max(prev.bestStreak || 0, remoteState.bestStreak || 0, prev.streakCount || 0, remoteState.streakCount || 0),
            brokenStreakDates: Array.from(
              new Set([...(prev.brokenStreakDates || []), ...(remoteState.brokenStreakDates || [])])
            ),
            settings: {
              ...prev.settings,
              ...(remoteState.settings || {}),
              jarvis: {
                ...prev.settings.jarvis,
                ...(remoteState.settings?.jarvis || {}),
              },
            },
            updatedAt: Math.max(localUpdated, remoteUpdated, Date.now()),
          };

          // Immediately save resolved state to computer local storage & IndexedDB
          saveAppState(resolvedState);

          // If local had items not yet in cloud, push to cloud
          const hasLocalAdditions =
            mergedEvents.length > remoteEvents.length ||
            mergedTasks.length > remoteTasks.length ||
            mergedSessions.length > remoteSessions.length ||
            mergedNotes.length > remoteNotes.length ||
            mergedJournal.length > remoteJournal.length;

          if (hasLocalAdditions) {
            cloudSync.saveImmediate(resolvedState);
          }

          return resolvedState;
        });

        pushNotification({
          type: 'info',
          title: 'Synced Across Devices',
          subtitle: 'Your schedule and workspace are up to date.',
          icon: 'Cloud',
          badgeText: 'CROSS-DEVICE',
          duration: 3000,
        });
      },
      onSyncStatusChange: (status, syncTime) => {
        setSyncStatus(status);
        if (syncTime) setLastSyncTime(syncTime);
        const user = cloudSync.getCurrentUser();
        if (user) setCurrentUser(user);
      },
    });
  }, [pushNotification]);

  const signInWithEmailPassword = useCallback(
    async (email: string = DEFAULT_USER_EMAIL, password: string = '') => {
      try {
        const user = await cloudSync.signInWithEmailPassword(email, password);
        setCurrentUser(user);
        if (user.displayName) {
          setState((prev) => {
            if (!prev.settings.profile.name || prev.settings.profile.name === 'Tyler') {
              return {
                ...prev,
                settings: {
                  ...prev.settings,
                  profile: {
                    ...prev.settings.profile,
                    name: user.displayName || prev.settings.profile.name,
                  },
                },
              };
            }
            return prev;
          });
        }
        pushNotification({
          type: 'achievement_unlock',
          title: 'Signed in Successfully!',
          subtitle: `Cross-device sync active for ${user.email || DEFAULT_USER_EMAIL}.`,
          icon: 'Cloud',
          badgeText: 'CONNECTED',
          duration: 4500,
        });
        cloudSync.scheduleSave(state);
        return user;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Could not complete email sign-in.';
        pushNotification({
          type: 'info',
          title: 'Sign-In Notice',
          subtitle: msg,
          icon: 'AlertCircle',
          badgeText: 'AUTH',
          duration: 6000,
        });
        throw err;
      }
    },
    [pushNotification, state]
  );

  const signUpWithEmailPassword = useCallback(
    async (email: string, password: string, displayName?: string) => {
      try {
        const user = await cloudSync.signUpWithEmailPassword(email, password, displayName);
        setCurrentUser(user);
        pushNotification({
          type: 'achievement_unlock',
          title: 'Account Created!',
          subtitle: `Cross-device sync active for ${user.email || email}.`,
          icon: 'Cloud',
          badgeText: 'CONNECTED',
          duration: 4500,
        });
        cloudSync.scheduleSave(state);
        return user;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Could not create account.';
        pushNotification({
          type: 'info',
          title: 'Account Notice',
          subtitle: msg,
          icon: 'AlertCircle',
          badgeText: 'AUTH',
          duration: 6000,
        });
        throw err;
      }
    },
    [pushNotification, state]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      const user = await cloudSync.signInWithGoogle();
      setCurrentUser(user);
      pushNotification({
        type: 'achievement_unlock',
        title: 'Signed in with Google!',
        subtitle: `Cross-device sync active for ${user.email || 'your account'}.`,
        icon: 'Cloud',
        badgeText: 'CONNECTED',
        duration: 4500,
      });
      cloudSync.scheduleSave(state);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not complete Google sign-in.';
      pushNotification({
        type: 'info',
        title: 'Google Sign-In Notice',
        subtitle: msg,
        icon: 'AlertCircle',
        badgeText: 'AUTH',
        duration: 6000,
      });
      throw err;
    }
  }, [pushNotification, state]);

  const signOutUser = useCallback(async () => {
    try {
      sound.playClick();
      await cloudSync.signOut();
      setCurrentUser(null);
      pushNotification({
        type: 'info',
        title: 'Signed Out',
        subtitle: 'Local workspace data is preserved safely on this device.',
        icon: 'LogOut',
        badgeText: 'AUTH',
        duration: 3500,
      });
    } catch (err) {
      console.error('Sign out error:', err);
    }
  }, [pushNotification]);

  const flushCloudSync = useCallback(async () => {
    await cloudSync.flushPendingSave();
  }, []);

  // Ensure any checklists are automatically reflected as events on the daily calendar
  useEffect(() => {
    setState((prev) => {
      let eventsUpdated = false;
      const currentEvents = [...prev.events];

      for (const list of prev.customChecklists) {
        if (list.autoSyncCalendar !== false) {
          const hasLinkedEvent = currentEvents.some(
            (e) => e.sourceChecklistId === list.id || (list.calendarEventId && e.id === list.calendarEventId)
          );
          if (!hasLinkedEvent) {
            const completedCount = list.items.filter((i) => i.completed).length;
            const totalCount = list.items.length;
            const allDone = totalCount > 0 && completedCount === totalCount;
            const targetDate = list.scheduledDate || getTodayString();
            const startTime = list.scheduledTime || (list.category === 'Routine' ? '07:30' : '10:00');

            const [h, m] = startTime.split(':').map(Number);
            const totalMins = (h * 60 + (m || 0) + 30) % 1440;
            const endH = String(Math.floor(totalMins / 60)).padStart(2, '0');
            const endM = String(totalMins % 60).padStart(2, '0');
            const endTime = `${endH}:${endM}`;

            currentEvents.push({
              id: 'evt_chk_' + list.id,
              title: `📋 ${list.title} (${completedCount}/${totalCount})`,
              date: targetDate,
              startTime,
              endTime,
              description:
                list.items.length > 0
                  ? list.items.map((it) => `${it.completed ? '☑' : '☐'} ${it.text}`).join('\n')
                  : 'No checklist items yet.',
              category: 'Checklist',
              priority: allDone ? 'low' : 'medium',
              color: allDone ? '#10b981' : '#6366f1',
              sourceType: 'checklist',
              sourceChecklistId: list.id,
            });
            eventsUpdated = true;
          }
        }
      }

      if (eventsUpdated) {
        return { ...prev, events: currentEvents };
      }
      return prev;
    });
  }, []);

  // Compute level dynamically based on current total XP
  const levelInfo = useMemo(() => {
    return calculateLevel(
      state.currentXP,
      state.settings.xpRules.baseLevelXp,
      state.settings.xpRules.levelMultiplier
    );
  }, [state.currentXP, state.settings.xpRules]);

  // STREAK MAINTENANCE & EXTENSION ENGINE (Follows real calendar days of the year)
  const maintainStreak = useCallback((activityReason = 'Daily Lock-In') => {
    const today = getTodayString();
    const yesterday = addDays(today, -1);

    setState((prev) => {
      // If already active today with an active streak, streak is already secured for today
      if (prev.lastActiveDate === today && prev.streakCount > 0) {
        return prev;
      }

      let newStreak = 1;
      let isContinued = false;

      if (prev.lastActiveDate === yesterday && prev.streakCount > 0) {
        newStreak = prev.streakCount + 1;
        isContinued = true;
      } else {
        newStreak = 1;
        isContinued = false;
      }

      // Play fiery audio sound & celebratory particle burst
      sound.playStreak();
      fireConfetti();

      // Trigger gamified streak notification
      pushNotification({
        type: 'streak_maintained',
        title: isContinued ? `🔥 STREAK EXTENDED: ${newStreak} DAYS!` : `🔥 LOCK-IN STREAK STARTED: DAY 1!`,
        subtitle: isContinued
          ? `Lock-in streak maintained with ${activityReason}! +15 Streak Bonus XP`
          : `First productive lock-in of your streak journey! +15 Bonus XP`,
        xpChange: 15,
        streak: newStreak,
        badgeText: `STREAK #${newStreak}`,
        duration: 5000,
      });

      const tx = {
        id: 'tx_streak_' + Date.now(),
        timestamp: Date.now(),
        date: today,
        amount: 15,
        type: 'gain' as const,
        reason: `Streak Lock-In Day #${newStreak}`,
      };

      const nextBest = Math.max(prev.bestStreak || 0, newStreak);
      const updatedBroken = (prev.brokenStreakDates || []).filter((d) => d !== today);

      return {
        ...prev,
        streakCount: newStreak,
        bestStreak: nextBest,
        lastActiveDate: today,
        brokenStreakDates: updatedBroken,
        streakUpdatedAt: Date.now(),
        currentXP: prev.currentXP + 15,
        totalXpEarned: prev.totalXpEarned + 15,
        xpTransactions: [tx, ...prev.xpTransactions],
        updatedAt: Date.now(),
      };
    });
  }, [pushNotification]);

  // BREAK STREAK (Manual reset or automatic missed-day break)
  const breakStreak = useCallback((reason = 'Streak broken manually') => {
    const today = getTodayString();
    sound.playClick();
    setState((prev) => {
      const prevBest = Math.max(prev.bestStreak || 0, prev.streakCount || 0);
      const brokenList = Array.from(new Set([...(prev.brokenStreakDates || []), today]));
      return {
        ...prev,
        streakCount: 0,
        bestStreak: prevBest,
        lastActiveDate: '',
        brokenStreakDates: brokenList,
        streakUpdatedAt: Date.now(),
        updatedAt: Date.now(),
      };
    });
    pushNotification({
      type: 'warning',
      title: 'Streak Broken — Reset to 0 Days',
      subtitle: `${reason}. Complete a study session or task to start Day 1 again.`,
      badgeText: 'STREAK RESET',
      duration: 5000,
    });
  }, [pushNotification]);

  // Automatically check if a calendar day of the year was missed and break streak if so
  useEffect(() => {
    const checkMissedCalendarDay = () => {
      const today = getTodayString();
      const yesterday = addDays(today, -1);

      setState((prev) => {
        if (prev.streakCount <= 0) return prev;
        if (!prev.lastActiveDate || prev.lastActiveDate === today || prev.lastActiveDate === yesterday) {
          return prev;
        }

        // Verify whether any study session, task completion, micro-habit, or discord check-in occurred yesterday
        const hadStudyYesterday = prev.studySessions.some((s) => s.date === yesterday);
        const hadTaskYesterday = prev.tasks.some((t) => t.completedDates?.includes(yesterday));
        const hadHabitYesterday = (prev.microHabits || []).some((h) =>
          h.completedDates?.includes(yesterday)
        );
        const hadDiscordYesterday =
          Boolean(prev.discordBreak?.checkIns?.[yesterday]) ||
          Boolean(prev.discordBreak?.gtecDates?.[yesterday]);

        if (hadStudyYesterday || hadTaskYesterday || hadHabitYesterday || hadDiscordYesterday) {
          return prev;
        }

        // At least one full calendar day was missed -> streak breaks!
        const missedDay = addDays(prev.lastActiveDate, 1);
        const prevBest = Math.max(prev.bestStreak || 0, prev.streakCount);
        const brokenList = Array.from(new Set([...(prev.brokenStreakDates || []), missedDay]));

        pushNotification({
          type: 'warning',
          title: 'Streak Broken (Missed Day)',
          subtitle: `You missed ${missedDay}. Your streak reset to 0 days — start fresh today!`,
          badgeText: 'STREAK LOST',
          duration: 6000,
        });

        return {
          ...prev,
          streakCount: 0,
          bestStreak: prevBest,
          lastActiveDate: '',
          brokenStreakDates: brokenList,
          streakUpdatedAt: Date.now(),
          updatedAt: Date.now(),
        };
      });
    };

    checkMissedCalendarDay();
    const interval = window.setInterval(checkMissedCalendarDay, 60000);
    return () => clearInterval(interval);
  }, [pushNotification]);

  // Check achievements automatically whenever state changes
  const checkAchievements = useCallback((currentState: AppState) => {
    const todayStr = getTodayString();
    const totalStudyHours = currentState.studySessions.reduce((acc, s) => acc + s.durationMinutes, 0) / 60;
    const discordDays = Object.values(currentState.discordBreak.checkIns).filter(Boolean).length;
    const totalCompletedTasks = currentState.tasks.filter(t => t.completed || (t.completedDates && t.completedDates.length > 0)).length;
    const currLvl = calculateLevel(currentState.currentXP, currentState.settings.xpRules.baseLevelXp, currentState.settings.xpRules.levelMultiplier).level;

    let modified = false;
    const updatedAchievements = currentState.achievements.map((ach) => {
      if (ach.unlockedAt) return ach;
      let shouldUnlock = false;

      if (ach.requirementType === 'streak' && currentState.streakCount >= ach.requirementValue) {
        shouldUnlock = true;
      } else if (ach.requirementType === 'study_hours' && totalStudyHours >= ach.requirementValue) {
        shouldUnlock = true;
      } else if (ach.requirementType === 'discord_days' && discordDays >= ach.requirementValue) {
        shouldUnlock = true;
      } else if (ach.requirementType === 'tasks_count' && totalCompletedTasks >= ach.requirementValue) {
        shouldUnlock = true;
      } else if (ach.requirementType === 'level' && currLvl >= ach.requirementValue) {
        shouldUnlock = true;
      }

      if (shouldUnlock) {
        modified = true;
        sound.playAchievement();
        fireSuperConfetti();
        pushNotification({
          type: 'achievement_unlock',
          title: `🏆 TROPHY UNLOCKED: ${ach.title}`,
          subtitle: `${ach.description} (+${ach.xpReward} XP)`,
          xpChange: ach.xpReward,
          icon: ach.icon,
          badgeText: 'ACHIEVEMENT',
          duration: 6000,
        });
        return { ...ach, unlockedAt: todayStr };
      }
      return ach;
    });

    if (modified) {
      setState(prev => ({ ...prev, achievements: updatedAchievements }));
    }
  }, [pushNotification]);

  // Award XP with automatic sound, transaction log, level-up celebration, and achievement checks
  const awardXp = useCallback((amount: number, reason: string) => {
    if (amount === 0) return;
    const today = getTodayString();
    
    setState((prev) => {
      const oldLevelInfo = calculateLevel(
        prev.currentXP,
        prev.settings.xpRules.baseLevelXp,
        prev.settings.xpRules.levelMultiplier
      );
      
      const newCurrentXp = Math.max(0, prev.currentXP + amount);
      const newTotalXp = amount > 0 ? prev.totalXpEarned + amount : prev.totalXpEarned;

      const newLevelInfo = calculateLevel(
        newCurrentXp,
        prev.settings.xpRules.baseLevelXp,
        prev.settings.xpRules.levelMultiplier
      );

      // Check level up event
      if (newLevelInfo.level > oldLevelInfo.level) {
        sound.playLevelUp();
        fireSuperConfetti();
        setLevelUpModal({ isOpen: true, level: newLevelInfo.level });
        pushNotification({
          type: 'level_up',
          title: `👑 LEVEL UP: LEVEL ${newLevelInfo.level}!`,
          subtitle: `Congratulations! You climbed from Level ${oldLevelInfo.level} to ${newLevelInfo.level}!`,
          xpChange: amount,
          level: newLevelInfo.level,
          badgeText: `LEVEL ${newLevelInfo.level}`,
          duration: 6500,
        });
      } else if (amount > 0) {
        sound.playXpGain();
        pushNotification({
          type: 'xp_gain',
          title: `+${amount} XP Earned!`,
          subtitle: reason,
          xpChange: amount,
          icon: 'Sparkles',
          badgeText: 'XP GAIN',
          duration: 3500,
        });
      }

      const tx = {
        id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        timestamp: Date.now(),
        date: today,
        amount,
        type: (amount > 0 ? 'gain' : 'spend') as 'gain' | 'spend',
        reason,
      };

      const next = {
        ...prev,
        currentXP: newCurrentXp,
        totalXpEarned: newTotalXp,
        xpTransactions: [tx, ...prev.xpTransactions],
      };

      setTimeout(() => checkAchievements(next), 200);
      return next;
    });
  }, [checkAchievements, pushNotification]);

  // STUDY SESSION TRACKER (Supports live timer sessions and offline/manual sessions)
  const addStudySession = useCallback((sessionData: Omit<StudySession, 'id' | 'timestamp'>) => {
    const isManual = sessionData.method === 'manual' || !!sessionData.loggedWithoutTimer;
    const newSession: StudySession = {
      ...sessionData,
      id: 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: Date.now(),
      method: isManual ? 'manual' : (sessionData.method || 'timer'),
      loggedWithoutTimer: isManual,
    };
    setState((prev) => {
      const next = {
        ...prev,
        studySessions: [newSession, ...prev.studySessions],
      };
      setTimeout(() => checkAchievements(next), 200);
      return next;
    });

    sound.playStudyComplete();
    fireConfetti();

    pushNotification({
      type: 'study_complete',
      title: isManual ? '📖 OFFLINE STUDY LOGGED!' : '🧠 STUDY LAB COMPLETED!',
      subtitle: isManual
        ? `Logged ${sessionData.durationMinutes} minutes of self-study without the timer. Great initiative!`
        : `Finished ${sessionData.durationMinutes} minutes of focused study. Keep sharpening your mind!`,
      xpChange: sessionData.xpEarned,
      icon: 'BookOpen',
      badgeText: isManual ? 'OFFLINE STUDY' : 'FOCUS LAB',
      duration: 5000,
    });

    if (sessionData.xpEarned > 0) {
      setTimeout(() => awardXp(sessionData.xpEarned, `${isManual ? 'Offline Study' : 'Study Lab'}: ${sessionData.durationMinutes}m`), 100);
    }

    // Maintain streak on study completion
    setTimeout(() => maintainStreak(`Study: ${sessionData.durationMinutes}m Session`), 150);
  }, [awardXp, checkAchievements, maintainStreak, pushNotification]);

  const deleteStudySession = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      studySessions: prev.studySessions.filter((s) => s.id !== id),
    }));
    sound.playClick();
    pushNotification({
      type: 'info',
      title: 'Session Removed',
      subtitle: 'Study session record was removed from your history.',
      icon: 'Trash2',
      badgeText: 'STATS',
      duration: 3500,
    });
  }, [pushNotification]);

  // COMPLETE STUDY SESSION LOGIC (Single Mode)
  const completeStudySession = useCallback(() => {
    sound.playTimerFinish();
    fireConfetti();

    setStudyTimer((currTimer) => {
      const elapsedMinutes = Math.max(1, Math.round(currTimer.initialDurationSeconds / 60));
      const xpPer25 = state.settings.xpRules.xpPer25MinStudy || 10;
      const xpEarned = Math.max(5, Math.round((elapsedMinutes / 25) * xpPer25));

      addStudySession({
        date: getTodayString(),
        subjectId: currTimer.selectedSubjectId,
        durationMinutes: elapsedMinutes,
        notes: currTimer.sessionNotes.trim() || undefined,
        xpEarned,
        method: 'timer',
        loggedWithoutTimer: false,
      });

      return {
        ...currTimer,
        isActive: false,
        secondsRemaining: currTimer.initialDurationSeconds,
        sessionNotes: '',
      };
    });
  }, [addStudySession, state.settings.xpRules.xpPer25MinStudy]);

  // COMPLETE STUDY BLOCK LOGIC (Split Mode)
  const completeStudyBlock = useCallback(() => {
    sound.playStudyComplete();
    fireConfetti();

    setStudyTimer((currTimer) => {
      if (currTimer.sessionMode !== 'split' || !currTimer.blocks || currTimer.blocks.length === 0) {
        return currTimer;
      }

      const currentBlock = currTimer.blocks[currTimer.currentBlockIndex];
      if (currentBlock) {
        const elapsedMinutes = currentBlock.durationMinutes;
        const xpPer25 = state.settings.xpRules.xpPer25MinStudy || 10;
        const xpEarned = Math.max(5, Math.round((elapsedMinutes / 25) * xpPer25));
        const sub = state.subjects.find((s) => s.id === currentBlock.subjectId);
        const subName = sub ? sub.name : 'Study Block';

        addStudySession({
          date: getTodayString(),
          subjectId: currentBlock.subjectId,
          durationMinutes: elapsedMinutes,
          notes: currentBlock.notes || `Block #${currTimer.currentBlockIndex + 1}: ${subName}`,
          xpEarned,
          method: 'timer',
          loggedWithoutTimer: false,
        });

        const nextIndex = currTimer.currentBlockIndex + 1;
        const hasNext = nextIndex < currTimer.blocks.length;

        if (hasNext) {
          const nextBlock = currTimer.blocks[nextIndex];
          const nextSub = state.subjects.find((s) => s.id === nextBlock.subjectId);
          const nextSubName = nextSub ? nextSub.name : 'Next Subject';

          pushNotification({
            type: 'study_complete',
            title: `🎉 Block ${currTimer.currentBlockIndex + 1} Finished!`,
            subtitle: `Completed ${formatMinutes(elapsedMinutes)} on ${subName} (+${xpEarned} XP). Up next: ${nextSubName} for ${formatMinutes(nextBlock.durationMinutes)}!`,
            xpChange: xpEarned,
            icon: 'Sparkles',
            badgeText: 'BLOCK DONE',
            duration: 6000,
          });

          const nextSecs = nextBlock.durationMinutes * 60;
          return {
            ...currTimer,
            currentBlockIndex: nextIndex,
            selectedSubjectId: nextBlock.subjectId,
            initialDurationSeconds: nextSecs,
            secondsRemaining: nextSecs,
            isActive: currTimer.autoAdvanceBlocks,
          };
        } else {
          // Marathon complete!
          fireSuperConfetti();
          sound.playLevelUp();
          pushNotification({
            type: 'study_complete',
            title: '🏆 FULL MARATHON COMPLETE!',
            subtitle: `All ${currTimer.blocks.length} study blocks finished! Outstanding dedication.`,
            xpChange: xpEarned,
            icon: 'Award',
            badgeText: 'MARATHON',
            duration: 8000,
          });

          const firstBlock = currTimer.blocks[0];
          const firstSecs = firstBlock.durationMinutes * 60;
          return {
            ...currTimer,
            isActive: false,
            currentBlockIndex: 0,
            selectedSubjectId: firstBlock.subjectId,
            initialDurationSeconds: firstSecs,
            secondsRemaining: firstSecs,
            totalSessionSecondsRemaining: currTimer.totalSessionInitialSeconds,
          };
        }
      }
      return currTimer;
    });
  }, [addStudySession, pushNotification, state.settings.xpRules.xpPer25MinStudy, state.subjects]);

  // Finish study session early (Single Mode) OR Save & Log Stopwatch Session
  const finishStudySessionEarly = useCallback(() => {
    setStudyTimer((currTimer) => {
      if (currTimer.sessionMode === 'stopwatch') {
        const elapsedSeconds = currTimer.stopwatchElapsedSeconds || 0;
        if (elapsedSeconds < 5) {
          sound.playClick();
          return {
            ...currTimer,
            isActive: false,
            stopwatchElapsedSeconds: 0,
          };
        }

        const elapsedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
        const xpPer25 = state.settings.xpRules.xpPer25MinStudy || 10;
        const xpEarned = Math.max(5, Math.round((elapsedMinutes / 25) * xpPer25));

        addStudySession({
          date: getTodayString(),
          subjectId: currTimer.selectedSubjectId,
          durationMinutes: elapsedMinutes,
          notes: currTimer.sessionNotes.trim() || 'Open Stopwatch Session',
          xpEarned,
          method: 'timer',
          loggedWithoutTimer: false,
        });

        sound.playTimerFinish();
        fireConfetti();

        return {
          ...currTimer,
          isActive: false,
          stopwatchElapsedSeconds: 0,
          sessionNotes: '',
        };
      }

      const elapsedSeconds = currTimer.initialDurationSeconds - currTimer.secondsRemaining;
      if (elapsedSeconds < 60) {
        sound.playClick();
        return {
          ...currTimer,
          isActive: false,
          secondsRemaining: currTimer.initialDurationSeconds,
        };
      }

      const elapsedMinutes = Math.round(elapsedSeconds / 60);
      const xpPer25 = state.settings.xpRules.xpPer25MinStudy || 10;
      const xpEarned = Math.max(5, Math.round((elapsedMinutes / 25) * xpPer25));

      addStudySession({
        date: getTodayString(),
        subjectId: currTimer.selectedSubjectId,
        durationMinutes: elapsedMinutes,
        notes: currTimer.sessionNotes.trim() || undefined,
        xpEarned,
        method: 'timer',
        loggedWithoutTimer: false,
      });

      return {
        ...currTimer,
        isActive: false,
        secondsRemaining: currTimer.initialDurationSeconds,
        sessionNotes: '',
      };
    });
  }, [addStudySession, state.settings.xpRules.xpPer25MinStudy]);

  // Skip to next block / Finish active block early (Split Mode)
  const skipToNextBlock = useCallback(() => {
    sound.playClick();
    setStudyTimer((currTimer) => {
      if (currTimer.sessionMode !== 'split' || !currTimer.blocks || currTimer.blocks.length === 0) {
        return currTimer;
      }
      const currentBlock = currTimer.blocks[currTimer.currentBlockIndex];
      if (!currentBlock) return currTimer;

      const elapsedSeconds = currTimer.initialDurationSeconds - currTimer.secondsRemaining;
      const elapsedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
      const xpPer25 = state.settings.xpRules.xpPer25MinStudy || 10;
      const xpEarned = Math.max(5, Math.round((elapsedMinutes / 25) * xpPer25));
      const sub = state.subjects.find((s) => s.id === currentBlock.subjectId);
      const subName = sub ? sub.name : 'Study Block';

      if (elapsedMinutes >= 1) {
        addStudySession({
          date: getTodayString(),
          subjectId: currentBlock.subjectId,
          durationMinutes: elapsedMinutes,
          notes: currentBlock.notes ? `${currentBlock.notes} (Partial)` : `Block #${currTimer.currentBlockIndex + 1}: ${subName}`,
          xpEarned,
          method: 'timer',
          loggedWithoutTimer: false,
        });
      }

      const nextIndex = currTimer.currentBlockIndex + 1;
      const hasNext = nextIndex < currTimer.blocks.length;

      if (hasNext) {
        const nextBlock = currTimer.blocks[nextIndex];
        const nextSecs = nextBlock.durationMinutes * 60;
        const nextSub = state.subjects.find((s) => s.id === nextBlock.subjectId);

        pushNotification({
          type: 'study_complete',
          title: `⏭️ Advanced to Block ${nextIndex + 1}`,
          subtitle: `Starting ${formatMinutes(nextBlock.durationMinutes)} on ${nextSub ? nextSub.name : 'Next Subject'}.`,
          xpChange: elapsedMinutes >= 1 ? xpEarned : undefined,
          icon: 'Sparkles',
          badgeText: 'NEXT BLOCK',
          duration: 5000,
        });

        return {
          ...currTimer,
          currentBlockIndex: nextIndex,
          selectedSubjectId: nextBlock.subjectId,
          initialDurationSeconds: nextSecs,
          secondsRemaining: nextSecs,
          isActive: currTimer.autoAdvanceBlocks,
        };
      } else {
        fireSuperConfetti();
        sound.playLevelUp();
        const firstBlock = currTimer.blocks[0];
        const firstSecs = firstBlock.durationMinutes * 60;
        return {
          ...currTimer,
          isActive: false,
          currentBlockIndex: 0,
          selectedSubjectId: firstBlock.subjectId,
          initialDurationSeconds: firstSecs,
          secondsRemaining: firstSecs,
          totalSessionSecondsRemaining: currTimer.totalSessionInitialSeconds,
        };
      }
    });
  }, [addStudySession, pushNotification, state.settings.xpRules.xpPer25MinStudy, state.subjects]);

  // GLOBAL TIMER ENGINE (Ticks accurately for both Countdown and Open Stopwatch modes)
  useEffect(() => {
    let interval: number | null = null;
    if (studyTimer.isActive) {
      if (studyTimer.sessionMode === 'stopwatch') {
        interval = window.setInterval(() => {
          setStudyTimer((prev) => ({
            ...prev,
            stopwatchElapsedSeconds: (prev.stopwatchElapsedSeconds || 0) + 1,
          }));
        }, 1000);
      } else if (studyTimer.secondsRemaining > 0) {
        interval = window.setInterval(() => {
          setStudyTimer((prev) => {
            if (prev.secondsRemaining <= 1) {
              return {
                ...prev,
                secondsRemaining: 0,
                isActive: false,
                totalSessionSecondsRemaining: Math.max(0, prev.totalSessionSecondsRemaining - 1),
              };
            }
            return {
              ...prev,
              secondsRemaining: prev.secondsRemaining - 1,
              totalSessionSecondsRemaining: Math.max(0, prev.totalSessionSecondsRemaining - 1),
            };
          });
        }, 1000);
      }
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [studyTimer.isActive, studyTimer.sessionMode, studyTimer.secondsRemaining]);

  // Handle completion when secondsRemaining hits 0 (Countdown / Split modes only)
  const isCompletingRef = useRef(false);
  useEffect(() => {
    if (
      studyTimer.sessionMode !== 'stopwatch' &&
      studyTimer.secondsRemaining === 0 &&
      !studyTimer.isActive &&
      !isCompletingRef.current
    ) {
      isCompletingRef.current = true;
      if (studyTimer.sessionMode === 'split') {
        completeStudyBlock();
      } else {
        completeStudySession();
      }
      setTimeout(() => {
        isCompletingRef.current = false;
      }, 1000);
    }
  }, [studyTimer.secondsRemaining, studyTimer.isActive, studyTimer.sessionMode, completeStudyBlock, completeStudySession]);

  // Study timer controls
  const startStudyTimer = useCallback(() => {
    sound.playClick();
    setStudyTimer((prev) => ({ ...prev, isActive: true }));
  }, []);

  const pauseStudyTimer = useCallback(() => {
    sound.playClick();
    setStudyTimer((prev) => ({ ...prev, isActive: false }));
  }, []);

  const resetStudyTimer = useCallback(() => {
    sound.playClick();
    setStudyTimer((prev) => {
      if (prev.sessionMode === 'stopwatch') {
        return {
          ...prev,
          isActive: false,
          stopwatchElapsedSeconds: 0,
        };
      }
      if (prev.sessionMode === 'split' && prev.blocks && prev.blocks.length > 0) {
        const firstBlock = prev.blocks[0];
        const firstSecs = firstBlock.durationMinutes * 60;
        return {
          ...prev,
          isActive: false,
          currentBlockIndex: 0,
          selectedSubjectId: firstBlock.subjectId,
          secondsRemaining: firstSecs,
          initialDurationSeconds: firstSecs,
          totalSessionSecondsRemaining: prev.totalSessionInitialSeconds,
        };
      }
      return {
        ...prev,
        isActive: false,
        secondsRemaining: prev.initialDurationSeconds,
      };
    });
  }, []);

  const setStudyTimerDuration = useCallback((minutes: number, isCustom = false) => {
    const mins = Math.max(1, Math.min(1440, minutes));
    const seconds = mins * 60;
    setStudyTimer((prev) => ({
      ...prev,
      isActive: false,
      presetMinutes: mins,
      isCustomMode: isCustom,
      secondsRemaining: seconds,
      initialDurationSeconds: seconds,
      totalSessionInitialSeconds: seconds,
      totalSessionSecondsRemaining: seconds,
    }));
  }, []);

  const setStudySubjectId = useCallback((id: string) => {
    setStudyTimer((prev) => ({ ...prev, selectedSubjectId: id }));
  }, []);

  const setStudySessionNotes = useCallback((notes: string) => {
    setStudyTimer((prev) => ({ ...prev, sessionNotes: notes }));
  }, []);

  const setCustomMinutesInput = useCallback((mins: number) => {
    setStudyTimer((prev) => ({ ...prev, customMinutesInput: mins }));
  }, []);

  // Star / Favorite Subject shortcut toggle
  const toggleStarSubject = useCallback((subjectId: string) => {
    sound.playClick();
    setStudyTimer((prev) => {
      const existing = prev.starredSubjectIds || [];
      const nextStarred = existing.includes(subjectId)
        ? existing.filter((id) => id !== subjectId)
        : [...existing, subjectId];
      return {
        ...prev,
        starredSubjectIds: nextStarred,
      };
    });
  }, []);

  // Split Session / Stopwatch / Single Mode Switcher
  const setSessionMode = useCallback((mode: 'single' | 'split' | 'stopwatch') => {
    sound.playClick();
    setStudyTimer((prev) => {
      if (mode === 'stopwatch') {
        return {
          ...prev,
          isActive: false,
          sessionMode: 'stopwatch',
        };
      }
      if (mode === 'split') {
        const blocks = prev.blocks && prev.blocks.length > 0 ? prev.blocks : DEFAULT_SPLIT_BLOCKS;
        const currentBlock = blocks[prev.currentBlockIndex] || blocks[0];
        const blockDurationSecs = currentBlock.durationMinutes * 60;
        const totalSecs = blocks.reduce((sum, b) => sum + b.durationMinutes * 60, 0);
        return {
          ...prev,
          isActive: false,
          sessionMode: 'split',
          blocks,
          currentBlockIndex: Math.min(prev.currentBlockIndex, blocks.length - 1),
          selectedSubjectId: currentBlock.subjectId,
          initialDurationSeconds: blockDurationSecs,
          secondsRemaining: blockDurationSecs,
          totalSessionInitialSeconds: totalSecs,
          totalSessionSecondsRemaining: totalSecs,
        };
      } else {
        const singleSecs = (prev.presetMinutes || 25) * 60;
        return {
          ...prev,
          isActive: false,
          sessionMode: 'single',
          selectedSubjectId: prev.selectedSubjectId === 'sub_general' ? (state.subjects[0]?.id || 'sub_design') : prev.selectedSubjectId,
          initialDurationSeconds: singleSecs,
          secondsRemaining: singleSecs,
        };
      }
    });
  }, [DEFAULT_SPLIT_BLOCKS, state.subjects]);

  const setStudyBlocks = useCallback((newBlocks: StudyBlock[]) => {
    setStudyTimer((prev) => {
      const validBlocks = newBlocks.length > 0 ? newBlocks : DEFAULT_SPLIT_BLOCKS;
      const safeIndex = Math.min(prev.currentBlockIndex, validBlocks.length - 1);
      const activeBlock = validBlocks[safeIndex];
      const blockDurationSecs = activeBlock.durationMinutes * 60;
      const totalSecs = validBlocks.reduce((sum, b) => sum + b.durationMinutes * 60, 0);

      return {
        ...prev,
        blocks: validBlocks,
        currentBlockIndex: safeIndex,
        selectedSubjectId: activeBlock.subjectId,
        initialDurationSeconds: prev.isActive ? prev.initialDurationSeconds : blockDurationSecs,
        secondsRemaining: prev.isActive ? prev.secondsRemaining : blockDurationSecs,
        totalSessionInitialSeconds: totalSecs,
        totalSessionSecondsRemaining: prev.isActive ? prev.totalSessionSecondsRemaining : totalSecs,
      };
    });
  }, [DEFAULT_SPLIT_BLOCKS]);

  const addStudyBlock = useCallback((block?: Partial<StudyBlock>) => {
    sound.playClick();
    setStudyTimer((prev) => {
      const defaultSub = state.subjects[0]?.id || 'sub_design';
      const newBlock: StudyBlock = {
        id: 'blk_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        subjectId: block?.subjectId || defaultSub,
        durationMinutes: block?.durationMinutes || 60,
        notes: block?.notes || '',
      };
      const newBlocks = [...(prev.blocks || []), newBlock];
      const totalSecs = newBlocks.reduce((sum, b) => sum + b.durationMinutes * 60, 0);
      return {
        ...prev,
        blocks: newBlocks,
        totalSessionInitialSeconds: totalSecs,
        totalSessionSecondsRemaining: prev.isActive ? prev.totalSessionSecondsRemaining + newBlock.durationMinutes * 60 : totalSecs,
      };
    });
  }, [state.subjects]);

  const updateStudyBlock = useCallback((id: string, updates: Partial<StudyBlock>) => {
    setStudyTimer((prev) => {
      const newBlocks = prev.blocks.map((b) => (b.id === id ? { ...b, ...updates } : b));
      const totalSecs = newBlocks.reduce((sum, b) => sum + b.durationMinutes * 60, 0);
      const isCurrent = prev.blocks[prev.currentBlockIndex]?.id === id;
      const activeBlock = newBlocks[prev.currentBlockIndex] || newBlocks[0];

      return {
        ...prev,
        blocks: newBlocks,
        selectedSubjectId: isCurrent ? (activeBlock?.subjectId || prev.selectedSubjectId) : prev.selectedSubjectId,
        initialDurationSeconds: isCurrent && !prev.isActive ? activeBlock.durationMinutes * 60 : prev.initialDurationSeconds,
        secondsRemaining: isCurrent && !prev.isActive ? activeBlock.durationMinutes * 60 : prev.secondsRemaining,
        totalSessionInitialSeconds: totalSecs,
        totalSessionSecondsRemaining: prev.isActive ? prev.totalSessionSecondsRemaining : totalSecs,
      };
    });
  }, []);

  const removeStudyBlock = useCallback((id: string) => {
    sound.playClick();
    setStudyTimer((prev) => {
      if (prev.blocks.length <= 1) return prev;
      const newBlocks = prev.blocks.filter((b) => b.id !== id);
      const safeIndex = Math.min(prev.currentBlockIndex, newBlocks.length - 1);
      const activeBlock = newBlocks[safeIndex];
      const totalSecs = newBlocks.reduce((sum, b) => sum + b.durationMinutes * 60, 0);

      return {
        ...prev,
        blocks: newBlocks,
        currentBlockIndex: safeIndex,
        selectedSubjectId: activeBlock.subjectId,
        initialDurationSeconds: !prev.isActive ? activeBlock.durationMinutes * 60 : prev.initialDurationSeconds,
        secondsRemaining: !prev.isActive ? activeBlock.durationMinutes * 60 : prev.secondsRemaining,
        totalSessionInitialSeconds: totalSecs,
        totalSessionSecondsRemaining: prev.isActive ? prev.totalSessionSecondsRemaining : totalSecs,
      };
    });
  }, []);

  const setCurrentBlockIndex = useCallback((index: number) => {
    sound.playClick();
    setStudyTimer((prev) => {
      if (!prev.blocks || index < 0 || index >= prev.blocks.length) return prev;
      const block = prev.blocks[index];
      const blockSecs = block.durationMinutes * 60;
      return {
        ...prev,
        currentBlockIndex: index,
        selectedSubjectId: block.subjectId,
        initialDurationSeconds: blockSecs,
        secondsRemaining: blockSecs,
      };
    });
  }, []);

  const setAutoAdvanceBlocks = useCallback((auto: boolean) => {
    setStudyTimer((prev) => ({ ...prev, autoAdvanceBlocks: auto }));
  }, []);

  const applySplitPreset = useCallback((presetType: 'tyler_6h' | 'marathon_4h' | 'power_3h' | 'even_split', totalHours = 6) => {
    sound.playClick();
    let newBlocks: StudyBlock[] = [];

    if (presetType === 'tyler_6h') {
      newBlocks = [
        { id: 'blk_' + Date.now() + '_1', subjectId: 'sub_design', durationMinutes: 180, notes: 'Design Technology: CAD, IA & Prototyping (3h)' },
        { id: 'blk_' + Date.now() + '_2', subjectId: 'sub_math', durationMinutes: 120, notes: 'Mathematics AI: Calculus & Statistics exercises (2h)' },
        { id: 'blk_' + Date.now() + '_3', subjectId: 'sub_english', durationMinutes: 60, notes: 'English A: Paper 1 & Review (1h)' },
      ];
    } else if (presetType === 'marathon_4h') {
      newBlocks = [
        { id: 'blk_' + Date.now() + '_1', subjectId: 'sub_design', durationMinutes: 120, notes: 'Design Technology: Ergonomics & Modeling (2h)' },
        { id: 'blk_' + Date.now() + '_2', subjectId: 'sub_math', durationMinutes: 120, notes: 'Mathematics AI: Functions & Modeling (2h)' },
      ];
    } else if (presetType === 'power_3h') {
      newBlocks = [
        { id: 'blk_' + Date.now() + '_1', subjectId: 'sub_math', durationMinutes: 90, notes: 'Mathematics AI: Intensive Drills (1.5h)' },
        { id: 'blk_' + Date.now() + '_2', subjectId: 'sub_german', durationMinutes: 90, notes: 'German B: Oral Presentation & Vocab (1.5h)' },
      ];
    } else if (presetType === 'even_split') {
      const subs = state.subjects.slice(0, 3);
      const perBlock = Math.round((totalHours * 60) / Math.max(1, subs.length));
      newBlocks = subs.map((s, idx) => ({
        id: 'blk_' + Date.now() + '_' + idx,
        subjectId: s.id,
        durationMinutes: perBlock,
        notes: `${s.name}: Focus Block`,
      }));
    }

    const totalSecs = newBlocks.reduce((acc, b) => acc + b.durationMinutes * 60, 0);
    const firstBlock = newBlocks[0] || { durationMinutes: 60, subjectId: state.subjects[0]?.id || 'sub_math' };
    const firstSecs = firstBlock.durationMinutes * 60;

    setStudyTimer((prev) => ({
      ...prev,
      sessionMode: 'split',
      blocks: newBlocks,
      currentBlockIndex: 0,
      isActive: false,
      selectedSubjectId: firstBlock.subjectId,
      secondsRemaining: firstSecs,
      initialDurationSeconds: firstSecs,
      totalSessionInitialSeconds: totalSecs,
      totalSessionSecondsRemaining: totalSecs,
    }));

    pushNotification({
      type: 'info',
      title: '🎯 Multi-Block Session Loaded',
      subtitle: `${newBlocks.length} blocks configured totaling ${formatMinutes(Math.round(totalSecs / 60))}. Ready to start!`,
      icon: 'Timer',
      badgeText: 'MARATHON',
      duration: 4000,
    });
  }, [pushNotification, state.subjects]);

  // FOCUS MODE TOGGLE
  const toggleFocusMode = useCallback(
    (explicitVal?: boolean) => {
      setIsFocusMode((prev) => {
        const nextVal = typeof explicitVal === 'boolean' ? explicitVal : !prev;
        sound.playFocusToggle(nextVal);
        if (nextVal) {
          pushNotification({
            type: 'info',
            title: '🧘 Focus Mode Activated',
            subtitle: 'Distractions muted & screen dimmed. Time to lock in.',
            icon: 'Sparkles',
            badgeText: 'FOCUS MODE',
            duration: 3500,
          });
        } else {
          sound.stopAmbientSound();
        }
        return nextVal;
      });
    },
    [pushNotification]
  );

  const setFocusMode = useCallback(
    (val: boolean) => {
      toggleFocusMode(val);
    },
    [toggleFocusMode]
  );

  // Global Keyboard listener for Focus Mode (Escape to exit, 'f' to toggle when not in input)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      const isInput =
        activeElement instanceof HTMLInputElement ||
        activeElement instanceof HTMLTextAreaElement ||
        activeElement?.getAttribute('contenteditable') === 'true';

      if (e.key === 'Escape' && isFocusMode) {
        e.preventDefault();
        toggleFocusMode(false);
      } else if ((e.key === 'f' || e.key === 'F') && !isInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // Toggle focus mode
        e.preventDefault();
        toggleFocusMode();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFocusMode, toggleFocusMode]);

  // Today helpers
  const today = getTodayString();

  const todayTasks = useMemo(() => {
    const todayDate = new Date();
    const todayDayOfWeek = todayDate.getDay(); // 0-6
    const todayMonth = todayDate.getMonth() + 1; // 1-12 (11 = November)
    const todayDayOfMonth = todayDate.getDate();
    const daysInMonth = new Date(todayDate.getFullYear(), todayMonth, 0).getDate();

    return state.tasks.filter((t) => {
      if (t.repeatType === 'daily') return true;
      if (t.repeatType === 'weekly' && t.repeatDays?.includes(todayDayOfWeek)) return true;
      if (t.repeatType === 'monthly') {
        const monthMatches = !t.repeatMonths?.length || t.repeatMonths.includes(todayMonth);
        const targetDay = t.repeatDayOfMonth || (t.dueDate ? Number(t.dueDate.split('-')[2]) : todayDayOfMonth);
        const effectiveTargetDay = Math.min(targetDay || todayDayOfMonth, daysInMonth);
        if (monthMatches && todayDayOfMonth === effectiveTargetDay) return true;
      }
      if (t.dueDate === today) return true;
      if (!t.dueDate && !t.completed) return true;
      return false;
    });
  }, [state.tasks, today]);

  const upcomingEvents = useMemo(() => {
    return state.events
      .filter((e) => e.date >= today)
      .sort((a, b) => {
        if (a.date === b.date) {
          return (a.startTime || '').localeCompare(b.startTime || '');
        }
        return a.date.localeCompare(b.date);
      });
  }, [state.events, today]);

  const todayStudyMinutes = useMemo(() => {
    return state.studySessions
      .filter((s) => s.date === today)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [state.studySessions, today]);

  const examStudyAnalysis = useMemo<ExamStudyAnalysis>(() => {
    return computeExamStudyPriorities({
      events: state.events,
      subjects: state.subjects,
      studySessions: state.studySessions,
      goals: state.goals,
      studyPlans: state.studyPlans,
      weeklyTargetMinutes: state.settings.studyGoals?.weeklyTargetMinutes || 900,
      todayStr: today,
    });
  }, [
    state.events,
    state.subjects,
    state.studySessions,
    state.goals,
    state.studyPlans,
    state.settings.studyGoals?.weeklyTargetMinutes,
    today,
  ]);

  const todayGamingMinutes = useMemo(() => {
    return state.gamingSessions
      .filter((s) => s.date === today)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [state.gamingSessions, today]);

  const completedTasksCountToday = useMemo(() => {
    return state.tasks.filter((t) => {
      if (t.completedDates && t.completedDates.includes(today)) return true;
      if (t.completed && t.dueDate === today) return true;
      return false;
    }).length;
  }, [state.tasks, today]);

  const discordFreeDaysCount = useMemo(() => {
    return Object.values(state.discordBreak.checkIns).filter(Boolean).length;
  }, [state.discordBreak.checkIns]);

  const isDiscordFreeToday = useMemo(() => {
    return !!state.discordBreak.checkIns[today];
  }, [state.discordBreak.checkIns, today]);

  const gtecDiscordDatesCount = useMemo(() => {
    return Object.values(state.discordBreak.gtecDates || {}).filter(Boolean).length;
  }, [state.discordBreak.gtecDates]);

  const isGtecDiscordDayToday = useMemo(() => {
    const weekday = parseISODate(today).getDay();
    const isScheduledWeekday = (state.discordBreak.gtecWeekdays || []).includes(weekday);
    const isMarkedDate = Boolean(state.discordBreak.gtecDates?.[today]);
    return isScheduledWeekday || isMarkedDate;
  }, [state.discordBreak.gtecWeekdays, state.discordBreak.gtecDates, today]);

  // TASK ACTIONS
  const addTask = useCallback((taskData: Omit<Task, 'id' | 'createdAt'>): Task => {
    const newTask: Task = {
      ...taskData,
      id: 'task_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      createdAt: getTodayString(),
    };
    setState((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
    }));
    sound.playClick();
    pushNotification({
      type: 'info',
      title: 'Task Created',
      subtitle: newTask.title,
      icon: 'CheckSquare',
      badgeText: newTask.category,
      duration: 3000,
    });
    return newTask;
  }, [pushNotification]);

  const updateTask = useCallback((id: string, updates: Partial<Task>) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
    }));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
    sound.playClick();
  }, []);

  const toggleTaskComplete = useCallback((id: string) => {
    const todayStr = getTodayString();
    setState((prev) => {
      const task = prev.tasks.find((t) => t.id === id);
      if (!task) return prev;

      const isNowCompleted = !task.completed;
      let completedDates = task.completedDates || [];

      if (isNowCompleted) {
        sound.playTaskComplete();
        fireConfetti();
        if (!completedDates.includes(todayStr)) {
          completedDates = [...completedDates, todayStr];
        }

        const xpAmount = task.xpReward || prev.settings.xpRules.xpPerTask || 20;

        // Push Task Complete Notification
        pushNotification({
          type: 'task_complete',
          title: `🎯 TASK COMPLETED!`,
          subtitle: task.title,
          xpChange: xpAmount,
          icon: 'CheckCircle2',
          badgeText: task.category,
          duration: 4500,
        });

        // Award XP
        setTimeout(() => awardXp(xpAmount, `Completed: ${task.title}`), 50);

        // Maintain or start streak
        setTimeout(() => maintainStreak(`Task Completion: ${task.title}`), 100);
      } else {
        completedDates = completedDates.filter((d) => d !== todayStr);
      }

      const updatedTasks = prev.tasks.map((t) =>
        t.id === id ? { ...t, completed: isNowCompleted, completedDates } : t
      );

      const hasAnyCompletedTaskToday = updatedTasks.some(
        (t) => t.completedDates?.includes(todayStr) || (t.completed && t.dueDate === todayStr)
      );

      const updatedMicroHabits = (prev.microHabits || []).map((habit) => {
        if (!habit.autoCompleteOnTask) return habit;
        const dates = habit.completedDates || [];
        if (isNowCompleted) {
          if (dates.includes(todayStr)) return habit;
          return { ...habit, completedDates: [...dates, todayStr] };
        }
        if (!hasAnyCompletedTaskToday && dates.includes(todayStr)) {
          return { ...habit, completedDates: dates.filter((d) => d !== todayStr) };
        }
        return habit;
      });

      const nextState = {
        ...prev,
        tasks: updatedTasks,
        microHabits: updatedMicroHabits,
        updatedAt: Date.now(),
      };

      setTimeout(() => checkAchievements(nextState), 200);

      return nextState;
    });
  }, [awardXp, checkAchievements, maintainStreak, pushNotification]);

  const clearCompletedTasks = useCallback(() => {
    setState((prev) => {
      const remaining = prev.tasks.filter((t) => !t.completed);
      const countRemoved = prev.tasks.length - remaining.length;
      if (countRemoved > 0) {
        sound.playClick();
        pushNotification({
          type: 'info',
          title: 'Tasks Cleared',
          subtitle: `Removed ${countRemoved} completed tasks.`,
          icon: 'Trash2',
          badgeText: 'CLEANUP',
          duration: 3500,
        });
      }
      return {
        ...prev,
        tasks: remaining,
      };
    });
  }, [pushNotification]);

  const updateTaskStatus = useCallback((id: string, status: TaskStatus) => {
    setState((prev) => {
      const task = prev.tasks.find((t) => t.id === id);
      if (!task) return prev;
      const isCompleted = status === 'completed';
      return {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, status, completed: isCompleted } : t)),
      };
    });
  }, []);

  // STUDY NOTES ACTIONS
  const addNote = useCallback(
    (noteData: Omit<StudyNote, 'id' | 'createdAt' | 'updatedAt'>): StudyNote => {
      const now = getTodayString();
      const newNote: StudyNote = {
        ...noteData,
        id: 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        notes: [newNote, ...prev.notes],
      }));
      sound.playClick();
      pushNotification({
        type: 'info',
        title: 'Study Note Created',
        subtitle: newNote.title,
        icon: 'FileText',
        badgeText: 'NOTES',
        duration: 3000,
      });
      return newNote;
    },
    [pushNotification]
  );

  const updateNote = useCallback((id: string, updates: Partial<StudyNote>) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...updates, updatedAt: getTodayString() } : n
      ),
    }));
  }, []);

  const deleteNote = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
    sound.playClick();
  }, []);

  // DAILY JOURNAL ACTIONS
  const addJournalEntry = useCallback(
    (entryData: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>): JournalEntry => {
      const now = Date.now();
      const newEntry: JournalEntry = {
        ...entryData,
        id: 'jrn_' + now + '_' + Math.random().toString(36).substring(2, 6),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        journalEntries: [newEntry, ...(prev.journalEntries || [])],
        updatedAt: now,
      }));
      sound.playTaskComplete();
      pushNotification({
        type: 'info',
        title: 'Journal Entry Saved',
        subtitle: newEntry.title || `Entry for ${newEntry.date} saved to your computer.`,
        icon: 'BookOpen',
        badgeText: 'JOURNAL',
        duration: 3500,
      });
      return newEntry;
    },
    [pushNotification]
  );

  const updateJournalEntry = useCallback((id: string, updates: Partial<JournalEntry>) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      journalEntries: (prev.journalEntries || []).map((entry) =>
        entry.id === id ? { ...entry, ...updates, updatedAt: now } : entry
      ),
      updatedAt: now,
    }));
    sound.playClick();
    pushNotification({
      type: 'info',
      title: 'Journal Entry Updated',
      subtitle: updates.title ? `"${updates.title}" saved.` : 'Your changes are autosaved.',
      icon: 'Check',
      badgeText: 'JOURNAL',
      duration: 2500,
    });
  }, [pushNotification]);

  const deleteJournalEntry = useCallback((id: string) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      journalEntries: (prev.journalEntries || []).filter((entry) => entry.id !== id),
      updatedAt: now,
    }));
    sound.playClick();
  }, []);

  // DAILY MICRO-HABITS ACTIONS
  const addMicroHabit = useCallback(
    (habitData: Omit<MicroHabit, 'id' | 'createdAt' | 'completedDates'>): MicroHabit => {
      const todayStr = getTodayString();
      const newHabit: MicroHabit = {
        ...habitData,
        id: 'mh_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        completedDates: [],
        createdAt: todayStr,
      };
      setState((prev) => ({
        ...prev,
        microHabits: [...(prev.microHabits || []), newHabit],
        updatedAt: Date.now(),
      }));
      sound.playClick();
      pushNotification({
        type: 'info',
        title: 'Micro-Habit Added',
        subtitle: newHabit.title,
        icon: 'Sparkles',
        badgeText: 'MICRO-HABIT',
        duration: 3000,
      });
      return newHabit;
    },
    [pushNotification]
  );

  const updateMicroHabit = useCallback((id: string, updates: Partial<MicroHabit>) => {
    setState((prev) => ({
      ...prev,
      microHabits: (prev.microHabits || []).map((h) => (h.id === id ? { ...h, ...updates } : h)),
      updatedAt: Date.now(),
    }));
  }, []);

  const deleteMicroHabit = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      microHabits: (prev.microHabits || []).filter((h) => h.id !== id),
      updatedAt: Date.now(),
    }));
    sound.playClick();
  }, []);

  const toggleMicroHabit = useCallback(
    (id: string, dateStr?: string) => {
      const targetDate = dateStr || getTodayString();
      const todayStr = getTodayString();
      let completedTitle: string | null = null;

      setState((prev) => {
        const habits = prev.microHabits || [];
        const target = habits.find((h) => h.id === id);
        if (!target) return prev;

        const existingDates = target.completedDates || [];
        const alreadyDone = existingDates.includes(targetDate);
        const nextDates = alreadyDone
          ? existingDates.filter((d) => d !== targetDate)
          : [...existingDates, targetDate];

        if (!alreadyDone && targetDate === todayStr) {
          completedTitle = target.title;
        }

        return {
          ...prev,
          microHabits: habits.map((h) =>
            h.id === id ? { ...h, completedDates: nextDates } : h
          ),
          updatedAt: Date.now(),
        };
      });

      if (completedTitle) {
        sound.playTaskComplete();
        fireConfetti();
        setTimeout(() => awardXp(10, `Micro-Habit: ${completedTitle}`), 50);
        setTimeout(() => maintainStreak(`Micro-Habit: ${completedTitle}`), 100);
      } else {
        sound.playClick();
      }
    },
    [awardXp, maintainStreak]
  );

  // QUIZ ACTIONS
  const addQuiz = useCallback(
    (quizData: Omit<Quiz, 'id' | 'createdAt'>): Quiz => {
      const newQuiz: Quiz = {
        ...quizData,
        id: 'quiz_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        createdAt: getTodayString(),
      };
      setState((prev) => ({
        ...prev,
        quizzes: [newQuiz, ...prev.quizzes],
      }));
      sound.playClick();
      pushNotification({
        type: 'info',
        title: 'AI Practice Quiz Ready',
        subtitle: `${newQuiz.title} (${newQuiz.totalQuestions} questions)`,
        icon: 'Brain',
        badgeText: 'QUIZ',
        duration: 4000,
      });
      return newQuiz;
    },
    [pushNotification]
  );

  const deleteQuiz = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      quizzes: prev.quizzes.filter((q) => q.id !== id),
    }));
    sound.playClick();
  }, []);

  const recordQuizAttempt = useCallback(
    (attemptData: Omit<QuizAttempt, 'id' | 'timestamp'>) => {
      const newAttempt: QuizAttempt = {
        ...attemptData,
        id: 'attempt_' + Date.now(),
        timestamp: Date.now(),
      };

      setState((prev) => {
        const nextAttempts = [newAttempt, ...prev.quizAttempts];
        // update best score on quiz
        const updatedQuizzes = prev.quizzes.map((q) => {
          if (q.id === newAttempt.quizId) {
            const currentBest = q.bestScore || 0;
            return {
              ...q,
              bestScore: Math.max(currentBest, newAttempt.score),
            };
          }
          return q;
        });

        return {
          ...prev,
          quizzes: updatedQuizzes,
          quizAttempts: nextAttempts,
        };
      });

      if (newAttempt.xpEarned > 0) {
        awardXp(
          newAttempt.xpEarned,
          `Completed Quiz: ${newAttempt.quizTitle} (${newAttempt.score}/${newAttempt.totalQuestions})`
        );
      }

      sound.playAchievement();
      fireConfetti();
      pushNotification({
        type: 'xp_gain',
        title: 'Quiz Completed!',
        subtitle: `Scored ${newAttempt.score}/${newAttempt.totalQuestions} • +${newAttempt.xpEarned} XP`,
        xpChange: newAttempt.xpEarned,
        icon: 'Trophy',
        badgeText: 'QUIZ RESULT',
        duration: 4500,
      });
    },
    [awardXp, pushNotification]
  );

  // STUDY PLAN ACTIONS
  const addStudyPlan = useCallback(
    (planData: Omit<StudyPlan, 'id' | 'createdAt'>): StudyPlan => {
      const newPlan: StudyPlan = {
        ...planData,
        id: 'plan_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        createdAt: getTodayString(),
      };
      setState((prev) => ({
        ...prev,
        studyPlans: [newPlan, ...prev.studyPlans],
      }));
      sound.playAchievement();
      pushNotification({
        type: 'info',
        title: 'Study Schedule Generated',
        subtitle: `${newPlan.title} (${newPlan.sessions.length} sessions)`,
        icon: 'Calendar',
        badgeText: 'STUDY PLAN',
        duration: 4500,
      });
      return newPlan;
    },
    [pushNotification]
  );

  const deleteStudyPlan = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      studyPlans: prev.studyPlans.filter((p) => p.id !== id),
    }));
    sound.playClick();
  }, []);

  const togglePlanSessionComplete = useCallback(
    (planId: string, sessionId: string) => {
      setState((prev) => {
        let earnedXp = 0;
        const updatedPlans = prev.studyPlans.map((p) => {
          if (p.id === planId) {
            const updatedSessions = p.sessions.map((s) => {
              if (s.id === sessionId) {
                const nowDone = !s.completed;
                if (nowDone) {
                  earnedXp = Math.max(10, Math.round((s.minutes / 25) * 15));
                }
                return { ...s, completed: nowDone };
              }
              return s;
            });
            return { ...p, sessions: updatedSessions };
          }
          return p;
        });

        if (earnedXp > 0) {
          setTimeout(() => awardXp(earnedXp, 'Study Plan Session Completed'), 100);
          sound.playTaskComplete();
          fireConfetti();
        }

        return {
          ...prev,
          studyPlans: updatedPlans,
        };
      });
    },
    [awardXp]
  );

  // STUDY GOAL ACTIONS
  const addGoal = useCallback(
    (goalData: Omit<StudyGoal, 'id'>): StudyGoal => {
      const newGoal: StudyGoal = {
        ...goalData,
        id: 'goal_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      };
      setState((prev) => ({
        ...prev,
        goals: [newGoal, ...prev.goals],
      }));
      sound.playClick();
      pushNotification({
        type: 'info',
        title: 'Study Goal Set',
        subtitle: `${newGoal.title} (${newGoal.targetMinutes}m target)`,
        icon: 'Target',
        badgeText: 'GOAL',
        duration: 3500,
      });
      return newGoal;
    },
    [pushNotification]
  );

  const updateGoal = useCallback((id: string, updates: Partial<StudyGoal>) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, ...updates } : g)),
    }));
  }, []);

  const deleteGoal = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));
    sound.playClick();
  }, []);

  const incrementGoalProgress = useCallback(
    (id: string, minutes: number) => {
      setState((prev) => {
        let reachedGoal = false;
        const updated = prev.goals.map((g) => {
          if (g.id === id) {
            const nextMin = g.currentMinutes + minutes;
            const completed = nextMin >= g.targetMinutes;
            if (completed && !g.completed) {
              reachedGoal = true;
            }
            return {
              ...g,
              currentMinutes: nextMin,
              completed,
            };
          }
          return g;
        });

        if (reachedGoal) {
          sound.playLevelUp();
          fireSuperConfetti();
          setTimeout(() => awardXp(50, 'Study Goal Achieved!'), 100);
          pushNotification({
            type: 'achievement_unlock',
            title: '🎯 STUDY GOAL CRUSHED!',
            subtitle: 'Target study minutes reached. Outstanding discipline, Tyler!',
            xpChange: 50,
            icon: 'Trophy',
            badgeText: 'GOAL COMPLETE',
            duration: 5500,
          });
        }

        return {
          ...prev,
          goals: updated,
        };
      });
    },
    [awardXp, pushNotification]
  );

  // CALENDAR EVENT ACTIONS
  const addEvent = useCallback((eventData: Omit<CalendarEvent, 'id'>): CalendarEvent => {
    const newEvent: CalendarEvent = {
      ...eventData,
      id: 'evt_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      createdAt: Date.now(),
    };
    setState((prev) => {
      const nextEvents = [...prev.events, newEvent];
      const nextState: AppState = {
        ...prev,
        events: nextEvents,
        updatedAt: Date.now(),
      };
      // Synchronously write to localStorage right away
      saveAppState(nextState);
      // Immediately start Firestore sync so closing the tab immediately will not lose it
      cloudSync.saveImmediate(nextState);
      return nextState;
    });
    sound.playClick();
    pushNotification({
      type: 'info',
      title: 'Event Scheduled',
      subtitle: `${newEvent.title} on ${newEvent.date}`,
      icon: 'Calendar',
      badgeText: newEvent.category,
      duration: 3500,
    });
    return newEvent;
  }, [pushNotification]);

  const updateEvent = useCallback((id: string, updates: Partial<CalendarEvent>) => {
    setState((prev) => {
      const nextEvents = prev.events.map((e) => (e.id === id ? { ...e, ...updates } : e));
      const nextState: AppState = {
        ...prev,
        events: nextEvents,
        updatedAt: Date.now(),
      };
      saveAppState(nextState);
      cloudSync.saveImmediate(nextState);
      return nextState;
    });
  }, []);

  const deleteEvent = useCallback((id: string) => {
    setState((prev) => {
      const nextEvents = prev.events.filter((e) => e.id !== id);
      const nextState: AppState = {
        ...prev,
        events: nextEvents,
        updatedAt: Date.now(),
      };
      saveAppState(nextState);
      cloudSync.saveImmediate(nextState);
      return nextState;
    });
    sound.playClick();
  }, []);

  // SUBJECT ACTIONS
  const addSubject = useCallback((subjectData: Omit<Subject, 'id'>) => {
    const newSub: Subject = {
      ...subjectData,
      id: 'sub_' + Date.now(),
    };
    setState((prev) => ({ ...prev, subjects: [...prev.subjects, newSub] }));
    sound.playClick();
  }, []);

  const updateSubject = useCallback((id: string, updates: Partial<Subject>) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === id ? { ...s, ...updates } : s)),
    }));
  }, []);

  const deleteSubject = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== id),
    }));
    sound.playClick();
  }, []);

  // GAME ACTIONS
  const addGame = useCallback((gameData: Omit<GameItem, 'id'>) => {
    const newGame: GameItem = {
      ...gameData,
      id: 'game_' + Date.now(),
    };
    setState((prev) => ({ ...prev, games: [...prev.games, newGame] }));
    sound.playClick();
  }, []);

  const updateGame = useCallback((id: string, updates: Partial<GameItem>) => {
    setState((prev) => ({
      ...prev,
      games: prev.games.map((g) => (g.id === id ? { ...g, ...updates } : g)),
    }));
  }, []);

  const deleteGame = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      games: prev.games.filter((g) => g.id !== id),
    }));
    sound.playClick();
  }, []);

  // GAMING SESSION
  const addGamingSession = useCallback((sessionData: Omit<GamingSession, 'id' | 'timestamp'>) => {
    const newSession: GamingSession = {
      ...sessionData,
      id: 'gsess_' + Date.now(),
      timestamp: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      gamingSessions: [newSession, ...prev.gamingSessions],
    }));
    sound.playClick();
  }, []);

  // CUSTOM CHECKLISTS WITH AUTOMATIC CALENDAR UPDATING
  const addCustomChecklist = useCallback(
    (listData: Omit<CustomChecklist, 'id'>) => {
      const id = 'chk_' + Date.now();
      const newList: CustomChecklist = {
        ...listData,
        id,
        autoSyncCalendar: listData.autoSyncCalendar !== false,
        scheduledDate: listData.scheduledDate || getTodayString(),
        scheduledTime: listData.scheduledTime || (listData.category === 'Routine' ? '07:30' : '10:00'),
      };

      setState((prev) => {
        const completedCount = newList.items.filter((i) => i.completed).length;
        const totalCount = newList.items.length;
        const allDone = totalCount > 0 && completedCount === totalCount;
        const targetDate = newList.scheduledDate || getTodayString();
        const startTime = newList.scheduledTime || '07:30';

        const [h, m] = startTime.split(':').map(Number);
        const totalMins = (h * 60 + (m || 0) + 30) % 1440;
        const endH = String(Math.floor(totalMins / 60)).padStart(2, '0');
        const endM = String(totalMins % 60).padStart(2, '0');
        const endTime = `${endH}:${endM}`;

        const calendarEvt: CalendarEvent = {
          id: 'evt_chk_' + id,
          title: `📋 ${newList.title} (${completedCount}/${totalCount})`,
          date: targetDate,
          startTime,
          endTime,
          description:
            newList.items.length > 0
              ? newList.items.map((it) => `${it.completed ? '☑' : '☐'} ${it.text}`).join('\n')
              : 'No checklist items yet.',
          category: 'Checklist',
          priority: allDone ? 'low' : 'medium',
          color: allDone ? '#10b981' : '#6366f1',
          sourceType: 'checklist',
          sourceChecklistId: id,
        };

        return {
          ...prev,
          customChecklists: [...prev.customChecklists, newList],
          events: [...prev.events, calendarEvt],
        };
      });

      sound.playClick();
      pushNotification({
        type: 'info',
        title: 'Checklist Added & Linked to Calendar',
        subtitle: `"${newList.title}" will now auto-update your daily schedule.`,
        icon: 'Calendar',
        badgeText: 'CALENDAR SYNC',
        duration: 3500,
      });
    },
    [pushNotification]
  );

  const updateCustomChecklist = useCallback((id: string, updates: Partial<CustomChecklist>) => {
    setState((prev) => {
      const updatedLists = prev.customChecklists.map((c) => (c.id === id ? { ...c, ...updates } : c));
      const target = updatedLists.find((c) => c.id === id);

      let updatedEvents = [...prev.events];
      if (target && target.autoSyncCalendar !== false) {
        const completedCount = target.items.filter((i) => i.completed).length;
        const totalCount = target.items.length;
        const allDone = totalCount > 0 && completedCount === totalCount;
        const targetDate = target.scheduledDate || getTodayString();
        const startTime = target.scheduledTime || (target.category === 'Routine' ? '07:30' : '10:00');

        const [h, m] = startTime.split(':').map(Number);
        const totalMins = (h * 60 + (m || 0) + 30) % 1440;
        const endH = String(Math.floor(totalMins / 60)).padStart(2, '0');
        const endM = String(totalMins % 60).padStart(2, '0');
        const endTime = `${endH}:${endM}`;

        const eventPayload: CalendarEvent = {
          id: target.calendarEventId || 'evt_chk_' + id,
          title: `📋 ${target.title} (${completedCount}/${totalCount})`,
          date: targetDate,
          startTime,
          endTime,
          description:
            target.items.length > 0
              ? target.items.map((it) => `${it.completed ? '☑' : '☐'} ${it.text}`).join('\n')
              : 'No checklist items yet.',
          category: 'Checklist',
          priority: allDone ? 'low' : 'medium',
          color: allDone ? '#10b981' : '#6366f1',
          sourceType: 'checklist',
          sourceChecklistId: id,
        };

        const existingIdx = updatedEvents.findIndex((e) => e.sourceChecklistId === id);
        if (existingIdx >= 0) {
          updatedEvents[existingIdx] = { ...updatedEvents[existingIdx], ...eventPayload };
        } else {
          updatedEvents.push(eventPayload);
        }
      }

      return {
        ...prev,
        customChecklists: updatedLists,
        events: updatedEvents,
      };
    });
  }, []);

  const deleteCustomChecklist = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      customChecklists: prev.customChecklists.filter((c) => c.id !== id),
      events: prev.events.filter((e) => e.sourceChecklistId !== id),
    }));
    sound.playClick();
  }, []);

  const toggleChecklistItem = useCallback((checklistId: string, itemId: string) => {
    setState((prev) => {
      const list = prev.customChecklists.find((c) => c.id === checklistId);
      if (!list) return prev;

      const item = list.items.find((i) => i.id === itemId);
      const isNowCompleted = item ? !item.completed : false;

      if (isNowCompleted) {
        sound.playTaskComplete();
      }

      const updatedItems = list.items.map((i) =>
        i.id === itemId ? { ...i, completed: isNowCompleted } : i
      );

      const completedCount = updatedItems.filter((i) => i.completed).length;
      const totalCount = updatedItems.length;
      const allDone = totalCount > 0 && completedCount === totalCount;

      const updatedList = { ...list, items: updatedItems };
      const updatedLists = prev.customChecklists.map((c) =>
        c.id === checklistId ? updatedList : c
      );

      // Automatically sync to calendar event
      let updatedEvents = [...prev.events];
      const targetDate = list.scheduledDate || getTodayString();
      const startTime = list.scheduledTime || (list.category === 'Routine' ? '07:30' : '10:00');

      const [h, m] = startTime.split(':').map(Number);
      const totalMins = (h * 60 + (m || 0) + 30) % 1440;
      const endH = String(Math.floor(totalMins / 60)).padStart(2, '0');
      const endM = String(totalMins % 60).padStart(2, '0');
      const endTime = `${endH}:${endM}`;

      const eventPayload: CalendarEvent = {
        id: list.calendarEventId || 'evt_chk_' + checklistId,
        title: `📋 ${list.title} (${completedCount}/${totalCount})`,
        date: targetDate,
        startTime,
        endTime,
        description:
          updatedItems.length > 0
            ? updatedItems.map((it) => `${it.completed ? '☑' : '☐'} ${it.text}`).join('\n')
            : 'No checklist items yet.',
        category: 'Checklist',
        priority: allDone ? 'low' : 'medium',
        color: allDone ? '#10b981' : '#6366f1',
        sourceType: 'checklist',
        sourceChecklistId: checklistId,
      };

      const existingIdx = updatedEvents.findIndex((e) => e.sourceChecklistId === checklistId);
      if (existingIdx >= 0) {
        updatedEvents[existingIdx] = { ...updatedEvents[existingIdx], ...eventPayload };
      } else {
        updatedEvents.push(eventPayload);
      }

      if (allDone && isNowCompleted) {
        sound.playAchievement();
        fireConfetti();
        pushNotification({
          type: 'task_complete',
          title: `✅ ROUTINE PERFECTED: ${list.title}`,
          subtitle: `All ${updatedItems.length} items checked! Calendar automatically updated. +15 XP`,
          xpChange: 15,
          icon: 'Sparkles',
          badgeText: 'ROUTINE',
          duration: 4500,
        });
        setTimeout(() => awardXp(15, `Completed all items in "${list.title}"`), 100);
        setTimeout(() => maintainStreak(`Routine Completed: ${list.title}`), 150);
      }

      return {
        ...prev,
        customChecklists: updatedLists,
        events: updatedEvents,
      };
    });
  }, [awardXp, maintainStreak, pushNotification]);

  const addChecklistItem = useCallback((checklistId: string, text: string) => {
    if (!text.trim()) return;
    setState((prev) => {
      const list = prev.customChecklists.find((c) => c.id === checklistId);
      if (!list) return prev;
      const newItem: ChecklistItem = {
        id: 'item_' + Date.now(),
        text: text.trim(),
        completed: false,
        order: list.items.length,
      };
      const updatedItems = [...list.items, newItem];
      const updatedList = { ...list, items: updatedItems };
      const updatedLists = prev.customChecklists.map((c) =>
        c.id === checklistId ? updatedList : c
      );

      // Auto update calendar event
      let updatedEvents = [...prev.events];
      const completedCount = updatedItems.filter((i) => i.completed).length;
      const totalCount = updatedItems.length;
      const existingIdx = updatedEvents.findIndex((e) => e.sourceChecklistId === checklistId);
      if (existingIdx >= 0) {
        updatedEvents[existingIdx] = {
          ...updatedEvents[existingIdx],
          title: `📋 ${list.title} (${completedCount}/${totalCount})`,
          description: updatedItems.map((it) => `${it.completed ? '☑' : '☐'} ${it.text}`).join('\n'),
        };
      }

      return {
        ...prev,
        customChecklists: updatedLists,
        events: updatedEvents,
      };
    });
    sound.playClick();
  }, []);

  const deleteChecklistItem = useCallback((checklistId: string, itemId: string) => {
    setState((prev) => {
      const list = prev.customChecklists.find((c) => c.id === checklistId);
      if (!list) return prev;
      const updatedItems = list.items.filter((i) => i.id !== itemId);
      const updatedList = { ...list, items: updatedItems };
      const updatedLists = prev.customChecklists.map((c) =>
        c.id === checklistId ? updatedList : c
      );

      // Auto update calendar event
      let updatedEvents = [...prev.events];
      const completedCount = updatedItems.filter((i) => i.completed).length;
      const totalCount = updatedItems.length;
      const existingIdx = updatedEvents.findIndex((e) => e.sourceChecklistId === checklistId);
      if (existingIdx >= 0) {
        updatedEvents[existingIdx] = {
          ...updatedEvents[existingIdx],
          title: `📋 ${list.title} (${completedCount}/${totalCount})`,
          description: updatedItems.map((it) => `${it.completed ? '☑' : '☐'} ${it.text}`).join('\n'),
        };
      }

      return {
        ...prev,
        customChecklists: updatedLists,
        events: updatedEvents,
      };
    });
    sound.playClick();
  }, []);

  const resetChecklist = useCallback((checklistId: string) => {
    setState((prev) => {
      const list = prev.customChecklists.find((c) => c.id === checklistId);
      if (!list) return prev;
      const updatedItems = list.items.map((i) => ({ ...i, completed: false }));
      const updatedList = { ...list, items: updatedItems };
      const updatedLists = prev.customChecklists.map((c) =>
        c.id === checklistId ? updatedList : c
      );

      // Auto update calendar event
      let updatedEvents = [...prev.events];
      const existingIdx = updatedEvents.findIndex((e) => e.sourceChecklistId === checklistId);
      if (existingIdx >= 0) {
        updatedEvents[existingIdx] = {
          ...updatedEvents[existingIdx],
          title: `📋 ${list.title} (0/${updatedItems.length})`,
          color: '#6366f1',
          description: updatedItems.map((it) => `☐ ${it.text}`).join('\n'),
        };
      }

      return {
        ...prev,
        customChecklists: updatedLists,
        events: updatedEvents,
      };
    });
    sound.playClick();
  }, []);


  // REWARDS
  const addReward = useCallback((rewardData: Omit<RewardItem, 'id'>) => {
    const newRew: RewardItem = {
      ...rewardData,
      id: 'rew_' + Date.now(),
    };
    setState((prev) => ({ ...prev, rewards: [...prev.rewards, newRew] }));
    sound.playClick();
  }, []);

  const updateReward = useCallback((id: string, updates: Partial<RewardItem>) => {
    setState((prev) => ({
      ...prev,
      rewards: prev.rewards.map((r) => (r.id === id ? { ...r, ...updates } : r)),
    }));
  }, []);

  const deleteReward = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      rewards: prev.rewards.filter((r) => r.id !== id),
    }));
    sound.playClick();
  }, []);

  const redeemReward = useCallback((rewardId: string): boolean => {
    let success = false;
    setState((prev) => {
      const rew = prev.rewards.find((r) => r.id === rewardId);
      if (!rew) return prev;
      if (prev.currentXP < rew.costXP) {
        pushNotification({
          type: 'info',
          title: 'Not Enough XP!',
          subtitle: `You need ${rew.costXP} XP (you currently have ${prev.currentXP} XP). Keep studying & completing tasks!`,
          icon: 'AlertCircle',
          badgeText: 'REWARD SHOP',
          duration: 4000,
        });
        return prev;
      }

      success = true;
      sound.playRewardRedeem();
      fireConfetti();

      pushNotification({
        type: 'reward_redeem',
        title: `🎁 REWARD REDEEMED!`,
        subtitle: `Enjoy: "${rew.title}"! You earned it with focused dedication.`,
        xpChange: -rew.costXP,
        icon: 'Gift',
        badgeText: 'PURCHASE',
        duration: 5000,
      });

      const redemption: RedeemedReward = {
        id: 'red_' + Date.now(),
        rewardId: rew.id,
        title: rew.title,
        costXP: rew.costXP,
        timestamp: Date.now(),
        date: getTodayString(),
      };

      const tx = {
        id: 'tx_' + Date.now(),
        timestamp: Date.now(),
        date: getTodayString(),
        amount: -rew.costXP,
        type: 'spend' as const,
        reason: `Redeemed: ${rew.title}`,
      };

      return {
        ...prev,
        currentXP: prev.currentXP - rew.costXP,
        redeemedRewards: [redemption, ...prev.redeemedRewards],
        xpTransactions: [tx, ...prev.xpTransactions],
      };
    });
    return success;
  }, [pushNotification]);

  // DISCORD BREAK
  const toggleDiscordCheckIn = useCallback((dateStr: string) => {
    setState((prev) => {
      const currentVal = !!prev.discordBreak.checkIns[dateStr];
      const newVal = !currentVal;
      const updatedCheckIns = { ...prev.discordBreak.checkIns, [dateStr]: newVal };
      
      const count = Object.values(updatedCheckIns).filter(Boolean).length;
      
      if (newVal) {
        sound.playTaskComplete();
        fireConfetti();

        if (count === 30) {
          fireSuperConfetti();
          sound.playLevelUp();
          pushNotification({
            type: 'achievement_unlock',
            title: '👑 30-DAY LOCK-IN MASTER!',
            subtitle: 'You completed the entire 30-day Discord break challenge! Pure digital sovereignty unlocked.',
            xpChange: 500,
            icon: 'Crown',
            badgeText: 'LEGENDARY',
            duration: 7000,
          });
        } else {
          pushNotification({
            type: 'discord_checkin',
            title: `🛡️ DISCORD-FREE DAY #${count}`,
            subtitle: 'Digital detox check-in logged! Staying locked into real-world goals.',
            xpChange: prev.settings.xpRules.xpPerDiscordDay || 25,
            icon: 'ShieldCheck',
            badgeText: `${count}/30 DAYS`,
            duration: 4500,
          });
        }

        setTimeout(() => awardXp(prev.settings.xpRules.xpPerDiscordDay, `Discord-Free Day #${count}`), 100);
        setTimeout(() => maintainStreak(`Discord Break Day #${count}`), 150);
      }

      const next = {
        ...prev,
        discordBreak: {
          ...prev.discordBreak,
          checkIns: updatedCheckIns,
        },
      };

      setTimeout(() => checkAchievements(next), 250);
      return next;
    });
  }, [awardXp, checkAchievements, maintainStreak, pushNotification]);

  const addDiscordReflection = useCallback((text: string) => {
    if (!text.trim()) return;
    setState((prev) => {
      const existing = prev.discordBreak.reflections || [];
      const dayNum = Object.values(prev.discordBreak.checkIns || {}).filter(Boolean).length || 1;
      const newReflection = {
        id: 'ref_' + Date.now(),
        date: getTodayString(),
        text: text.trim(),
        note: text.trim(),
        dayNumber: dayNum,
      };
      sound.playTaskComplete();
      pushNotification({
        type: 'info',
        title: 'Focus Reflection Saved',
        subtitle: `Day ${dayNum} mindfulness log recorded.`,
        xpChange: 15,
        icon: 'Sparkles',
        duration: 3500,
      });
      setTimeout(() => awardXp(15, 'Focus Reflection Journal'), 100);
      return {
        ...prev,
        discordBreak: {
          ...prev.discordBreak,
          reflections: [newReflection, ...existing],
        },
      };
    });
  }, [awardXp, pushNotification]);

  const toggleGtecWeekday = useCallback((weekday: number) => {
    sound.playClick();
    setState((prev) => {
      const current = prev.discordBreak.gtecWeekdays || [];
      const nextWeekdays = current.includes(weekday)
        ? current.filter((d) => d !== weekday)
        : [...current, weekday].sort((a, b) => a - b);
      return {
        ...prev,
        discordBreak: {
          ...prev.discordBreak,
          gtecWeekdays: nextWeekdays,
        },
        updatedAt: Date.now(),
      };
    });
  }, []);

  const toggleGtecDate = useCallback(
    (dateStr: string, note?: string) => {
      sound.playClick();
      setState((prev) => {
        const currentDates = prev.discordBreak.gtecDates || {};
        const isAdding = !currentDates[dateStr] || Boolean(note && note.trim());
        const updatedDates = {
          ...currentDates,
          [dateStr]: note && note.trim() ? true : !currentDates[dateStr],
        };
        const currentLogs = prev.discordBreak.gtecLogs || [];
        let updatedLogs = currentLogs;

        if (updatedDates[dateStr]) {
          const cleanNote = note?.trim() || 'Used Discord for GTEC';
          const existingIdx = currentLogs.findIndex((l) => l.date === dateStr);
          if (existingIdx >= 0) {
            updatedLogs = currentLogs.map((l, idx) =>
              idx === existingIdx ? { ...l, note: cleanNote } : l
            );
          } else {
            updatedLogs = [
              {
                id: 'gtec_' + Date.now(),
                date: dateStr,
                note: cleanNote,
              },
              ...currentLogs,
            ];
          }
        } else {
          updatedLogs = currentLogs.filter((l) => l.date !== dateStr);
        }

        return {
          ...prev,
          discordBreak: {
            ...prev.discordBreak,
            gtecDates: updatedDates,
            gtecLogs: updatedLogs,
          },
          updatedAt: Date.now(),
        };
      });

      if (dateStr === getTodayString()) {
        pushNotification({
          type: 'info',
          title: 'GTEC Discord Day Updated',
          subtitle: 'GTEC Discord usage is exempt from your Discord Break.',
          icon: 'ShieldCheck',
          badgeText: 'GTEC',
          duration: 3500,
        });
      }
    },
    [pushNotification]
  );

  // REMINDERS
  const addReminder = useCallback((reminderData: Omit<ReminderItem, 'id'>) => {
    const newRem: ReminderItem = {
      ...reminderData,
      id: 'rem_' + Date.now(),
    };
    setState((prev) => ({
      ...prev,
      reminders: [newRem, ...prev.reminders],
    }));
    sound.playClick();
    pushNotification({
      type: 'info',
      title: 'Reminder Saved',
      subtitle: `${newRem.title} (${newRem.date})`,
      icon: 'Bell',
      badgeText: newRem.priority.toUpperCase(),
      duration: 3500,
    });
  }, [pushNotification]);

  const updateReminder = useCallback((id: string, updates: Partial<ReminderItem>) => {
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, ...updates } : r)),
    }));
  }, []);

  const deleteReminder = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.id !== id),
    }));
    sound.playClick();
  }, []);

  // SETTINGS & SYSTEM
  const updateSettings = useCallback((newSettings: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...newSettings,
        profile: { ...prev.settings.profile, ...(newSettings.profile || {}) },
        studyGoals: { ...prev.settings.studyGoals, ...(newSettings.studyGoals || {}) },
        gamingLimits: { ...prev.settings.gamingLimits, ...(newSettings.gamingLimits || {}) },
        xpRules: { ...prev.settings.xpRules, ...(newSettings.xpRules || {}) },
        appearance: { ...prev.settings.appearance, ...(newSettings.appearance || {}) },
        calendar: { ...prev.settings.calendar, ...(newSettings.calendar || {}) },
      },
    }));
    sound.playClick();
    pushNotification({
      type: 'info',
      title: 'Settings Saved',
      subtitle: 'Your custom configuration is saved.',
      icon: 'Settings',
      badgeText: 'SYSTEM',
      duration: 3000,
    });
  }, [pushNotification]);

  const resetAllData = useCallback(() => {
    const initial = getInitialState();
    setState(initial);
    saveAppState(initial);
    sound.playClick();
    pushNotification({
      type: 'info',
      title: 'Canvas Reset to Clean State',
      subtitle: 'All items reset to 0 XP, Level 1, and ready for you to customize from scratch!',
      icon: 'RotateCcw',
      badgeText: 'CLEAN RESET',
      duration: 5000,
    });
  }, [pushNotification]);

  const importData = useCallback((imported: AppState): boolean => {
    try {
      if (!imported || !imported.tasks || !imported.settings) {
        pushNotification({
          type: 'info',
          title: 'Import Failed',
          subtitle: 'Invalid JSON backup format.',
          icon: 'AlertTriangle',
          badgeText: 'ERROR',
          duration: 4000,
        });
        return false;
      }
      setState(imported);
      saveAppState(imported);
      fireConfetti();
      sound.playAchievement();
      pushNotification({
        type: 'info',
        title: 'Import Successful',
        subtitle: 'Tyler OS loaded from backup file!',
        icon: 'CheckCircle2',
        badgeText: 'BACKUP',
        duration: 4000,
      });
      return true;
    } catch {
      return false;
    }
  }, [pushNotification]);

  const speakJarvisText = useCallback((text: string) => {
    setIsJarvisSpeaking(true);
    speechEngine.speak(text, () => {
      setIsJarvisSpeaking(false);
    });
  }, []);

  const stopJarvisSpeaking = useCallback(() => {
    speechEngine.stopSpeaking();
    setIsJarvisSpeaking(false);
  }, []);

  const executeJarvisActions = useCallback(
    (actions: any[]) => {
      let executedCount = 0;
      for (const act of actions) {
        if (!act || !act.type) continue;
        const type = act.type;

        if (type === 'create_task') {
          const payload = act.payload || act;
          addTask({
            title: payload.title || 'New Task',
            description: payload.description || '',
            category: payload.category || 'School',
            subjectId: payload.subjectId || state.subjects[0]?.id || 'sub_math',
            dueDate: payload.dueDate || getTodayString(),
            dueTime: payload.dueTime || payload.time || '17:00',
            time: payload.time || payload.dueTime || '17:00',
            priority: payload.priority || 'medium',
            status: payload.status || 'not_started',
            estimatedMinutes: payload.estimatedMinutes || 30,
            tags: payload.tags || ['jarvis'],
            repeatType: payload.repeatType || 'none',
            repeatDays: payload.repeatDays || [],
            completed: false,
            completedDates: [],
            xpReward: payload.xpReward || 20,
          });
          executedCount++;
        } else if (type === 'complete_task') {
          const payload = act.payload || act;
          let targetId = payload.taskId;
          if (!targetId && payload.taskTitleQuery) {
            const match = state.tasks.find((t) =>
              t.title.toLowerCase().includes(payload.taskTitleQuery.toLowerCase())
            );
            if (match) targetId = match.id;
          }
          if (targetId) {
            toggleTaskComplete(targetId);
            executedCount++;
          }
        } else if (type === 'delete_task') {
          const payload = act.payload || act;
          if (payload.deleteAllCompleted) {
            clearCompletedTasks();
            executedCount++;
          } else {
            let targetId = payload.taskId;
            if (!targetId && payload.taskTitleQuery) {
              const match = state.tasks.find((t) =>
                t.title.toLowerCase().includes(payload.taskTitleQuery.toLowerCase())
              );
              if (match) targetId = match.id;
            }
            if (targetId) {
              deleteTask(targetId);
              executedCount++;
            }
          }
        } else if (type === 'update_task') {
          const payload = act.payload || act;
          let targetId = payload.taskId;
          if (!targetId && payload.taskTitleQuery) {
            const match = state.tasks.find((t) =>
              t.title.toLowerCase().includes(payload.taskTitleQuery.toLowerCase())
            );
            if (match) targetId = match.id;
          }
          if (targetId && payload.updates) {
            updateTask(targetId, payload.updates);
            executedCount++;
          }
        } else if (type === 'create_event') {
          const payload = act.payload || act;
          addEvent({
            title: payload.title || 'Event',
            description: payload.description || '',
            date: payload.date || getTodayString(),
            startTime: payload.startTime || '09:00',
            endTime: payload.endTime || '10:00',
            category: payload.category || 'exam',
            priority: payload.priority || 'high',
            color: payload.color || '#6366f1',
          });
          executedCount++;
        } else if (type === 'delete_event') {
          const payload = act.payload || act;
          let targetId = payload.eventId;
          if (!targetId && payload.eventTitleQuery) {
            const match = state.events.find((e) =>
              e.title.toLowerCase().includes(payload.eventTitleQuery.toLowerCase())
            );
            if (match) targetId = match.id;
          }
          if (targetId) {
            deleteEvent(targetId);
            executedCount++;
          }
        } else if (type === 'create_reminder') {
          const payload = act.payload || act;
          addReminder({
            title: payload.title || 'Reminder',
            date: payload.date || getTodayString(),
            time: payload.time || '12:00',
            category: payload.category || 'study',
            priority: payload.priority || 'medium',
            isDismissed: false,
          });
          executedCount++;
        } else if (type === 'start_timer') {
          const payload = act.payload || act;
          const mins = payload.durationMinutes || 25;
          setStudyTimerDuration(mins, true);
          if (payload.subjectId) {
            setStudySubjectId(payload.subjectId);
          }
          startStudyTimer();
          executedCount++;
        } else if (type === 'stop_timer') {
          pauseStudyTimer();
          executedCount++;
        } else if (type === 'reset_timer') {
          resetStudyTimer();
          executedCount++;
        } else if (type === 'toggle_focus_mode') {
          toggleFocusMode();
          executedCount++;
        } else if (type === 'create_note') {
          const payload = act.payload || act;
          addNote({
            title: payload.title || 'Note',
            content: payload.content || '',
            subjectId: payload.subjectId || state.subjects[0]?.id || 'sub_math',
            tags: payload.tags || ['jarvis'],
          });
          executedCount++;
        } else if (type === 'create_journal_entry') {
          const payload = act.payload || act;
          addJournalEntry({
            date: payload.date || getTodayString(),
            title: payload.title || 'Daily Reflection',
            content: payload.content || '',
            mood: payload.mood || 'good',
            highlights: Array.isArray(payload.highlights) ? payload.highlights : [],
            tags: Array.isArray(payload.tags) ? payload.tags : [],
          });
          executedCount++;
        } else if (type === 'create_study_plan') {
          const payload = act.payload || act;
          addStudyPlan({
            title: payload.title || 'Exam Study Plan',
            subjectId: payload.subjectId || state.subjects[0]?.id || 'sub_math',
            examDate: payload.examDate || addDays(getTodayString(), 7),
            dailyMinutes: payload.dailyMinutes || 30,
            sessions: payload.sessions || [],
          });
          executedCount++;
        } else if (type === 'create_quiz') {
          const payload = act.payload || act;
          addQuiz({
            title: payload.title || 'Practice Quiz',
            topic: payload.topic || payload.title || 'Practice Topic',
            subjectId: payload.subjectId || state.subjects[0]?.id || 'sub_math',
            questions: payload.questions || [],
            totalQuestions: payload.questions?.length || 5,
          });
          executedCount++;
        } else if (type === 'update_goal') {
          const payload = act.payload || act;
          addGoal({
            title: payload.title || 'Study Goal',
            targetMinutes: payload.targetMinutes || 120,
            currentMinutes: 0,
            subjectId: payload.subjectId || state.subjects[0]?.id || 'sub_math',
            completed: false,
          });
          executedCount++;
        } else if (type === 'award_xp') {
          const payload = act.payload || act;
          awardXp(payload.amount || 25, payload.reason || 'JARVIS Command Reward');
          executedCount++;
        } else if (type === 'navigate') {
          const payload = act.payload || act;
          if (payload.tab) {
            setTargetNavTab(payload.tab);
            executedCount++;
          }
        }
      }
      return executedCount;
    },
    [
      addTask,
      state.subjects,
      state.tasks,
      state.events,
      toggleTaskComplete,
      clearCompletedTasks,
      deleteTask,
      updateTask,
      addEvent,
      deleteEvent,
      addReminder,
      setStudyTimerDuration,
      setStudySubjectId,
      startStudyTimer,
      pauseStudyTimer,
      resetStudyTimer,
      toggleFocusMode,
      addNote,
      addJournalEntry,
      addStudyPlan,
      addQuiz,
      addGoal,
      awardXp,
    ]
  );

  const confirmJarvisAction = useCallback(() => {
    if (jarvisConfirmation.pendingActions.length > 0) {
      executeJarvisActions(jarvisConfirmation.pendingActions);
      sound.playJarvisSuccess();
      pushNotification({
        type: 'info',
        title: 'Action Confirmed',
        subtitle: 'JARVIS executed the scheduled commands.',
        icon: 'Bot',
        badgeText: 'JARVIS',
        duration: 3500,
      });
    }
    setJarvisConfirmation({
      isOpen: false,
      title: '',
      message: '',
      actionType: '',
      pendingActions: [],
    });
  }, [jarvisConfirmation, executeJarvisActions, pushNotification]);

  const cancelJarvisAction = useCallback(() => {
    setJarvisConfirmation({
      isOpen: false,
      title: '',
      message: '',
      actionType: '',
      pendingActions: [],
    });
    sound.playClick();
  }, []);

  const submitJarvisCommand = useCallback(
    async (command: string, isVoice: boolean = false): Promise<{ reply: string; actionCount: number }> => {
      const cleanCmd = command.trim();
      if (!cleanCmd) return { reply: '', actionCount: 0 };

      setIsJarvisProcessing(true);
      sound.playJarvisAcknowledge();

      const stateSummary = {
        subjects: state.subjects.map((s) => ({ id: s.id, name: s.name })),
        tasks: state.tasks.slice(0, 30).map((t) => ({
          id: t.id,
          title: t.title,
          dueDate: t.dueDate,
          dueTime: t.dueTime || t.time,
          completed: t.completed,
          subjectId: t.subjectId,
          priority: t.priority,
          status: t.status,
        })),
        events: state.events.slice(0, 15).map((e) => ({
          id: e.id,
          title: e.title,
          date: e.date,
          startTime: e.startTime,
          category: e.category,
        })),
        reminders: state.reminders.slice(0, 10),
        todayStudyMinutes,
        userLevel: levelInfo.level,
        userXp: state.currentXP,
        isStudyTimerActive: studyTimer.isActive,
      };

      try {
        const res = await fetch('/api/jarvis/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command: cleanCmd,
            appState: stateSummary,
          }),
        });

        const data = await res.json();
        const replyText = data.reply || 'Understood, Tyler. System updated.';
        const actions = data.actions || [];
        const requiresConfirmation = data.requiresConfirmation || false;

        setJarvisResponse(replyText);

        let actionCount = 0;
        if (requiresConfirmation && actions.length > 0) {
          setJarvisConfirmation({
            isOpen: true,
            title: 'Confirm Operation',
            message: data.confirmationPrompt || replyText,
            actionType: actions[0]?.type || 'operation',
            pendingActions: actions,
          });
        } else if (actions.length > 0) {
          actionCount = executeJarvisActions(actions);
          sound.playJarvisSuccess();
        }

        // Voice speech feedback
        if (isVoice || state.settings.jarvis?.voiceFeedbackEnabled || state.settings.jarvis?.autoSpeak) {
          speakJarvisText(replyText);
        }

        // Log command in state
        const logItem: JarvisLogItem = {
          id: 'jlog_' + Date.now(),
          timestamp: Date.now(),
          command: cleanCmd,
          reply: replyText,
          actionCount: actions.length,
          executedActions: actions.map((a: any) => a.type || 'action'),
          actionsExecuted: actions.map((a: any) => a.type || 'action'),
          isVoice,
        };

        setState((prev) => ({
          ...prev,
          jarvisLogs: [logItem, ...(prev.jarvisLogs || []).slice(0, 49)],
        }));

        setIsJarvisProcessing(false);
        return { reply: replyText, actionCount };
      } catch (err) {
        console.error('JARVIS command failed:', err);
        const fallback = 'I experienced an issue processing that instruction, Tyler. Please try again.';
        setJarvisResponse(fallback);
        setIsJarvisProcessing(false);
        return { reply: fallback, actionCount: 0 };
      }
    },
    [
      state.subjects,
      state.tasks,
      state.events,
      state.reminders,
      state.currentXP,
      state.settings.jarvis?.voiceFeedbackEnabled,
      state.settings.jarvis?.autoSpeak,
      todayStudyMinutes,
      levelInfo.level,
      studyTimer.isActive,
      executeJarvisActions,
      speakJarvisText,
    ]
  );

  const startJarvisListening = useCallback(() => {
    sound.playJarvisChime();
    setIsJarvisListening(true);
    setJarvisTranscript('');
    setIsJarvisOpen(true);

    speechEngine.startListening({
      onStart: () => {
        setIsJarvisListening(true);
      },
      onInterimResult: (interim) => {
        setJarvisTranscript(interim);
      },
      onFinalResult: (final) => {
        setJarvisTranscript(final);
        setIsJarvisListening(false);
        // Automatically submit the spoken command
        submitJarvisCommand(final, true);
      },
      onError: (err) => {
        setIsJarvisListening(false);
        pushNotification({
          type: 'info',
          title: 'Voice Assistant Notice',
          subtitle: err,
          icon: 'MicOff',
          badgeText: 'VOICE',
          duration: 4000,
        });
      },
      onEnd: () => {
        setIsJarvisListening(false);
      },
    });
  }, [pushNotification, submitJarvisCommand]);

  const stopJarvisListening = useCallback(() => {
    speechEngine.stopListening();
    setIsJarvisListening(false);
  }, []);

  // Sync Voice Engine Settings (Cadence & Preferred Voice)
  useEffect(() => {
    const jarvisSettings = state.settings.jarvis;
    if (jarvisSettings) {
      if (jarvisSettings.speechRate || jarvisSettings.speechPitch) {
        speechEngine.setCadence(jarvisSettings.speechRate || 0.98, jarvisSettings.speechPitch || 1.0);
      }
      if (jarvisSettings.selectedVoiceURI) {
        speechEngine.setVoiceByURI(jarvisSettings.selectedVoiceURI);
      }
    }
  }, [state.settings.jarvis?.speechRate, state.settings.jarvis?.speechPitch, state.settings.jarvis?.selectedVoiceURI]);

  // Periodic Upcoming Events & Tasks Watcher
  useEffect(() => {
    const notifSettings = state.settings.notifications;
    const isEnabled = notifSettings?.enabled !== false;
    if (!isEnabled) return;

    const runEventCheck = () => {
      notificationManager.checkUpcomingEvents(state.events, state.tasks, {
        leadMinutes: notifSettings?.notifyBeforeMinutes || 15,
        browserNotifications: notifSettings?.browserNotifications ?? true,
        voiceAnnounce: notifSettings?.voiceAnnounce ?? true,
        onTriggerAlert: (alert) => {
          if (notifSettings?.soundAlert !== false) {
            sound.playNotification();
          }

          pushNotification({
            type: alert.type === 'task_due' ? 'task_complete' : 'info',
            title: alert.title,
            subtitle: alert.subtitle,
            icon: alert.type === 'task_due' ? 'Clock' : 'Calendar',
            badgeText: alert.type === 'task_due' ? 'DUE SOON' : 'UPCOMING',
            duration: 8000,
          });

          // Optional voice announcement by Jarvis with crystal clarity
          if (notifSettings?.voiceAnnounce !== false && (state.settings.jarvis?.voiceFeedbackEnabled !== false)) {
            setTimeout(() => {
              speakJarvisText(alert.voiceMessage);
            }, 700);
          }
        },
      });
      // Evaluate Exam-Driven Study Session Reminders (Midterms Mar 3-5 & EOY May 24-26)
      notificationManager.checkExamStudyReminders(examStudyAnalysis, {
        enabled: notifSettings?.examStudyRemindersEnabled !== false,
        reminderTime: notifSettings?.examStudyReminderTime || '16:00',
        snoozedUntil: notifSettings?.examStudySnoozedUntil,
        isTimerActive: studyTimer.isActive,
        todayStudyMinutes,
        browserNotifications: notifSettings?.browserNotifications ?? true,
        onTriggerExamAlert: (alert) => {
          if (notifSettings?.soundAlert !== false) {
            sound.playNotification();
          }

          pushNotification({
            type: 'exam_study_reminder',
            title: alert.title,
            subtitle: alert.subtitle,
            icon: 'BookOpen',
            badgeText: 'EXAM STUDY PRIORITY',
            subjectId: alert.subjectId,
            duration: 10000,
          });

          if (
            notifSettings?.voiceAnnounce !== false &&
            state.settings.jarvis?.voiceFeedbackEnabled !== false
          ) {
            setTimeout(() => {
              speakJarvisText(alert.voiceMessage);
            }, 800);
          }
        },
      });
    };

    // Run check immediately on mount and every 20 seconds
    runEventCheck();
    const interval = setInterval(runEventCheck, 20000);
    return () => clearInterval(interval);
  }, [
    state.events,
    state.tasks,
    state.settings.notifications,
    state.settings.jarvis?.voiceFeedbackEnabled,
    examStudyAnalysis,
    studyTimer.isActive,
    todayStudyMinutes,
    pushNotification,
    speakJarvisText,
  ]);

  const requestNotificationPermission = useCallback(async () => {
    const granted = await notificationManager.requestPermission();
    setNotificationPermission(notificationManager.getPermissionStatus());
    if (granted) {
      pushNotification({
        type: 'info',
        title: 'Notifications Enabled',
        subtitle: 'You will receive timely alerts before your classes, exams, and tasks!',
        icon: 'Bell',
        badgeText: 'ALERTS ACTIVE',
        duration: 4500,
      });
    } else {
      pushNotification({
        type: 'warning',
        title: 'Browser Notification Permission',
        subtitle: 'Please allow notification permissions in your browser bar for desktop/mobile alerts.',
        icon: 'BellOff',
        badgeText: 'NOTICE',
        duration: 5000,
      });
    }
    return granted;
  }, [pushNotification]);

  const testEventNotification = useCallback(() => {
    const testTitle = 'IB Math Calculus Exam';
    const testSubtitle = 'Starts in 15 minutes at Room 304';
    const voiceMsg = 'Tyler, your event "IB Math Calculus Exam" starts in 15 minutes.';

    sound.playNotification();
    notificationManager.sendBrowserNotification(
      `Upcoming: ${testTitle}`,
      testSubtitle,
      'test_event_alert'
    );

    pushNotification({
      type: 'info',
      title: `Upcoming Event: ${testTitle}`,
      subtitle: testSubtitle,
      icon: 'Calendar',
      badgeText: 'TEST ALERT',
      duration: 6000,
    });

    if (state.settings.notifications?.voiceAnnounce !== false) {
      setTimeout(() => {
        speakJarvisText(voiceMsg);
      }, 500);
    }
  }, [pushNotification, speakJarvisText, state.settings.notifications?.voiceAnnounce]);

  const startStudyForSubject = useCallback(
    (subjectId: string, durationMinutes = 35, autoStart = false) => {
      const mins = Math.max(5, Math.min(240, durationMinutes));
      const seconds = mins * 60;
      sound.playClick();
      setStudyTimer((prev) => ({
        ...prev,
        sessionMode: 'single',
        selectedSubjectId: subjectId,
        presetMinutes: mins,
        secondsRemaining: seconds,
        initialDurationSeconds: seconds,
        totalSessionInitialSeconds: seconds,
        totalSessionSecondsRemaining: seconds,
        isActive: autoStart,
      }));
      setTargetNavTab('study');
    },
    []
  );

  const triggerExamStudyReminderNow = useCallback(() => {
    const payload = notificationManager.buildExamStudyAlertPayload(examStudyAnalysis);
    if (!payload) return;

    sound.playNotification();
    if (state.settings.notifications?.browserNotifications !== false) {
      notificationManager.sendBrowserNotification(
        payload.title,
        payload.subtitle,
        `exam_study_manual_${Date.now()}`
      );
    }

    pushNotification({
      type: 'exam_study_reminder',
      title: payload.title,
      subtitle: `${payload.subtitle} (Click to start timer)`,
      icon: 'BookOpen',
      badgeText: 'EXAM STUDY PRIORITY',
      subjectId: payload.subjectId,
      duration: 10000,
    });

    if (state.settings.notifications?.voiceAnnounce !== false) {
      setTimeout(() => {
        speakJarvisText(payload.voiceMessage);
      }, 400);
    }
  }, [
    examStudyAnalysis,
    pushNotification,
    speakJarvisText,
    state.settings.notifications?.browserNotifications,
    state.settings.notifications?.voiceAnnounce,
  ]);

  const snoozeExamStudyReminder = useCallback(
    (minutes = 60) => {
      const snoozedUntil = Date.now() + minutes * 60 * 1000;
      updateSettings({
        notifications: {
          ...state.settings.notifications,
          examStudySnoozedUntil: snoozedUntil,
        },
      });
      pushNotification({
        type: 'info',
        title: 'Study Reminder Snoozed',
        subtitle: `Paused exam priority reminders for ${minutes} minutes.`,
        icon: 'Clock',
        badgeText: 'SNOOZED',
        duration: 3000,
      });
    },
    [pushNotification, state.settings.notifications, updateSettings]
  );

  const testJarvisVoice = useCallback((sampleText?: string) => {
    speechEngine.testVoice(sampleText);
  }, []);

  const getAvailableVoices = useCallback(() => {
    return speechEngine.getAvailableVoices();
  }, []);

  const setJarvisVoice = useCallback(
    (voiceURI: string) => {
      speechEngine.setVoiceByURI(voiceURI);
      updateSettings({
        jarvis: {
          ...state.settings.jarvis,
          selectedVoiceURI: voiceURI,
        },
      });
    },
    [state.settings.jarvis, updateSettings]
  );

  const setJarvisCadence = useCallback(
    (rate: number, pitch: number) => {
      speechEngine.setCadence(rate, pitch);
      updateSettings({
        jarvis: {
          ...state.settings.jarvis,
          speechRate: rate,
          speechPitch: pitch,
        },
      });
    },
    [state.settings.jarvis, updateSettings]
  );

  const saveToComputerNow = useCallback(() => {
    setIsAutosaving(true);
    saveAppState(stateRef.current);
    try {
      localStorage.setItem(
        STUDY_TIMER_STORAGE_KEY,
        JSON.stringify({
          ...studyTimerRef.current,
          isActive: false,
        })
      );
    } catch {}
    setLastLocalAutosaveTime(new Date());
    setTimeout(() => {
      setIsAutosaving(false);
    }, 400);

    pushNotification({
      type: 'info',
      title: 'Autosaved to Computer',
      subtitle: 'Your workspace, tasks, events, and timer are safely saved.',
      icon: 'CheckCircle2',
      badgeText: 'LOCAL STORAGE',
      duration: 2500,
    });
  }, [pushNotification]);

  const exportLocalBackup = useCallback(() => {
    exportDataAsJSON(stateRef.current);
    pushNotification({
      type: 'info',
      title: 'Backup Downloaded',
      subtitle: 'A full JSON backup file has been saved to your computer downloads.',
      icon: 'Download',
      badgeText: 'BACKUP',
      duration: 3000,
    });
  }, [pushNotification]);

  const value = {
    state,
    lastLocalAutosaveTime,
    isAutosaving,
    saveToComputerNow,
    exportLocalBackup,
    levelInfo,
    todayTasks,
    upcomingEvents,
    todayStudyMinutes,
    todayGamingMinutes,
    completedTasksCountToday,
    discordFreeDaysCount,
    isDiscordFreeToday,
    isGtecDiscordDayToday,
    gtecDiscordDatesCount,
    notifications,
    dismissNotification,
    pushNotification,
    levelUpModal,
    closeLevelUpModal,
    isFocusMode,
    toggleFocusMode,
    setFocusMode,
    studyTimer,
    startStudyTimer,
    pauseStudyTimer,
    resetStudyTimer,
    setStudyTimerDuration,
    setStudySubjectId,
    setStudySessionNotes,
    setCustomMinutesInput,
    finishStudySessionEarly,
    completeStudySession,
    setSessionMode,
    toggleStarSubject,
    setStudyBlocks,
    addStudyBlock,
    updateStudyBlock,
    removeStudyBlock,
    setCurrentBlockIndex,
    skipToNextBlock,
    setAutoAdvanceBlocks,
    applySplitPreset,
    addTask,
    updateTask,
    deleteTask,
    toggleTaskComplete,
    clearCompletedTasks,
    updateTaskStatus,
    addNote,
    updateNote,
    deleteNote,
    addJournalEntry,
    updateJournalEntry,
    deleteJournalEntry,
    addMicroHabit,
    updateMicroHabit,
    deleteMicroHabit,
    toggleMicroHabit,
    addQuiz,
    deleteQuiz,
    recordQuizAttempt,
    addStudyPlan,
    deleteStudyPlan,
    togglePlanSessionComplete,
    addGoal,
    updateGoal,
    deleteGoal,
    incrementGoalProgress,
    targetNavTab,
    setTargetNavTab,
    isJarvisOpen,
    setIsJarvisOpen,
    isJarvisListening,
    isJarvisProcessing,
    isJarvisSpeaking,
    jarvisTranscript,
    jarvisResponse,
    jarvisConfirmation,
    startJarvisListening,
    stopJarvisListening,
    submitJarvisCommand,
    confirmJarvisAction,
    cancelJarvisAction,
    speakJarvisText,
    stopJarvisSpeaking,
    notificationPermission,
    requestNotificationPermission,
    testEventNotification,
    examStudyAnalysis,
    startStudyForSubject,
    triggerExamStudyReminderNow,
    snoozeExamStudyReminder,
    testJarvisVoice,
    getAvailableVoices,
    setJarvisVoice,
    setJarvisCadence,
    addEvent,
    updateEvent,
    deleteEvent,
    addSubject,
    updateSubject,
    deleteSubject,
    addGame,
    updateGame,
    deleteGame,
    addStudySession,
    deleteStudySession,
    addGamingSession,
    addCustomChecklist,
    updateCustomChecklist,
    deleteCustomChecklist,
    toggleChecklistItem,
    addChecklistItem,
    deleteChecklistItem,
    resetChecklist,
    currentUser,
    syncStatus,
    lastSyncTime,
    signInWithEmailPassword,
    signUpWithEmailPassword,
    signInWithGoogle,
    signOutUser,
    flushCloudSync,
    isAuthModalOpen,
    setIsAuthModalOpen,
    isDomainAuthModalOpen,
    setIsDomainAuthModalOpen,
    addReward,
    updateReward,
    deleteReward,
    redeemReward,
    toggleDiscordCheckIn,
    addDiscordReflection,
    toggleGtecWeekday,
    toggleGtecDate,
    addReminder,
    updateReminder,
    deleteReminder,
    awardXp,
    maintainStreak,
    breakStreak,
    updateSettings,
    resetAllData,
    importData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
