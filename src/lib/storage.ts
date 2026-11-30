import { AppState, CustomChecklist, GameItem, RewardItem, Subject, Task, CalendarEvent, Achievement, ReminderItem, StudySession, MicroHabit } from '../types';
import { getTodayString, addDays } from './dateUtils';

const STORAGE_KEY = 'tyler_personal_stuff_os_clean_v1';
const STORAGE_BACKUP_KEY = 'tyler_personal_stuff_os_backup_v1';
const STORAGE_LAST_SAVED_KEY = 'tyler_last_autosaved_at';
export const STUDY_TIMER_STORAGE_KEY = 'tyler_study_timer_v1';
const IDB_NAME = 'TylerPersonalComputerDB';
const IDB_VERSION = 1;
const IDB_STORE_WORKSPACE = 'workspace';
const IDB_STORE_KEY = 'root_state';

// Cross-tab synchronization channel for Google Chrome
let crossTabChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    crossTabChannel = new BroadcastChannel('tyler_personal_computer_sync');
  } catch (e) {
    console.warn('BroadcastChannel not supported:', e);
  }
}

/**
 * Open or initialize the IndexedDB database on the user's computer disk.
 * IndexedDB provides gigabytes of durable storage in Google Chrome that
 * persists across closing the browser and computer restarts.
 */
function openComputerDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported in this environment'));
    }
    const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(IDB_STORE_WORKSPACE)) {
        db.createObjectStore(IDB_STORE_WORKSPACE);
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

/**
 * Asynchronously save state to IndexedDB on the computer disk.
 */
export async function saveToComputerIndexedDB(state: AppState): Promise<void> {
  try {
    const db = await openComputerDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_WORKSPACE, 'readwrite');
      const store = tx.objectStore(IDB_STORE_WORKSPACE);
      const req = store.put(state, IDB_STORE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB computer save notice:', err);
  }
}

/**
 * Asynchronously load state from IndexedDB on the computer disk.
 */
export async function loadFromComputerIndexedDB(): Promise<AppState | null> {
  try {
    const db = await openComputerDatabase();
    return await new Promise<AppState | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_WORKSPACE, 'readonly');
      const store = tx.objectStore(IDB_STORE_WORKSPACE);
      const req = store.get(IDB_STORE_KEY);
      req.onsuccess = () => {
        resolve(req.result || null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB computer load notice:', err);
    return null;
  }
}

/**
 * Save study timer directly to IndexedDB
 */
export async function saveStudyTimerToComputerIndexedDB(timerState: any): Promise<void> {
  try {
    const db = await openComputerDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_WORKSPACE, 'readwrite');
      const store = tx.objectStore(IDB_STORE_WORKSPACE);
      const req = store.put(timerState, 'timer_state');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB study timer save notice:', err);
  }
}

/**
 * Load study timer from IndexedDB
 */
export async function loadStudyTimerFromComputerIndexedDB(): Promise<any | null> {
  try {
    const db = await openComputerDatabase();
    return await new Promise<any | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_WORKSPACE, 'readonly');
      const store = tx.objectStore(IDB_STORE_WORKSPACE);
      const req = store.get('timer_state');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/**
 * Estimate local storage space on this computer.
 */
export async function getComputerStorageDiagnostics(): Promise<{
  isPersisted: boolean;
  usedKb: number;
  quotaMb: number;
  browser: string;
}> {
  let isPersisted = false;
  let usedKb = 0;
  let quotaMb = 0;

  if (typeof window !== 'undefined' && navigator.storage) {
    try {
      if (navigator.storage.persisted) {
        isPersisted = await navigator.storage.persisted();
      }
      if (navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        usedKb = Math.round((est.usage || 0) / 1024);
        quotaMb = Math.round((est.quota || 0) / (1024 * 1024));
      }
    } catch {}
  }

  const browser = typeof navigator !== 'undefined' && navigator.userAgent.includes('Chrome')
    ? 'Google Chrome'
    : 'Modern Browser';

  return { isPersisted, usedKb, quotaMb, browser };
}

export const DEFAULT_SUBJECTS: Subject[] = [
  { id: 'sub_design', name: 'Design Technology', code: 'DES-HL', level: 'HL', color: '#8b5cf6', icon: 'Palette', targetGrade: '7', syllabusTopics: ['Ergonomics', 'CAD & Modeling', 'Sustainable Production', 'User-Centered Design'] },
  { id: 'sub_politics', name: 'Global Politics', code: 'GLO-HL', level: 'HL', color: '#06b6d4', icon: 'Globe', targetGrade: '7', syllabusTopics: ['Power & Sovereignty', 'Human Rights', 'Development', 'Peace & Conflict'] },
  { id: 'sub_music', name: 'Music', code: 'MUS-HL', level: 'HL', color: '#ec4899', icon: 'Music', targetGrade: '7', syllabusTopics: ['Creating', 'Performing', 'Contemporary Music Maker', 'Musical Analysis'] },
  { id: 'sub_german', name: 'German B', code: 'GER-SL', level: 'SL', color: '#f59e0b', icon: 'Languages', targetGrade: '6', syllabusTopics: ['Identities', 'Experiences', 'Human Ingenuity', 'Oral Presentation'] },
  { id: 'sub_english', name: 'English A', code: 'ENG-SL', level: 'SL', color: '#3b82f6', icon: 'BookOpen', targetGrade: '7', syllabusTopics: ['Readers, Writers & Texts', 'Paper 1 Analysis', 'Paper 2 Comparative', 'Individual Oral'] },
  { id: 'sub_math', name: 'Mathematics AI', code: 'MAI-SL', level: 'SL', color: '#6366f1', icon: 'Calculator', targetGrade: '7', syllabusTopics: ['Functions & Modeling', 'Statistics & Probability', 'Calculus', 'Math Exploration IA'] },
];

export const DEFAULT_GAMES: GameItem[] = [
  { id: 'game_mc', name: 'Minecraft', icon: 'Box', color: '#10b981', dailyLimitMinutes: 120 },
  { id: 'game_eafc', name: 'EA FC 26', icon: 'Trophy', color: '#3b82f6', dailyLimitMinutes: 60 },
  { id: 'game_gtag', name: 'Gorilla Tag', icon: 'Activity', color: '#f59e0b', dailyLimitMinutes: 45 },
  { id: 'game_other', name: 'Other Gaming', icon: 'Gamepad2', color: '#8b5cf6', dailyLimitMinutes: 60 },
];

export const DEFAULT_CHECKLISTS: CustomChecklist[] = [
  {
    id: 'chk_morning',
    title: 'School Morning Routine',
    icon: 'Sun',
    category: 'Daily Routine',
    items: [
      { id: 'item_1', text: 'Get dressed & hydrate', completed: false, order: 0 },
      { id: 'item_2', text: 'Eat high-protein breakfast', completed: false, order: 1 },
      { id: 'item_3', text: 'Pack laptop & charger', completed: false, order: 2 },
      { id: 'item_4', text: 'Pack IB binders & calculator', completed: false, order: 3 },
      { id: 'item_5', text: 'Check daily timetable & room changes', completed: false, order: 4 },
      { id: 'item_6', text: 'Leave house by 07:45 AM', completed: false, order: 5 },
    ],
  },
  {
    id: 'chk_before_gaming',
    title: 'Before Gaming Lock-in',
    icon: 'ShieldCheck',
    category: 'Self Control',
    items: [
      { id: 'item_g1', text: 'All daily homework finished & turned in', completed: false, order: 0 },
      { id: 'item_g2', text: 'Tomorrow school bag prepared', completed: false, order: 1 },
      { id: 'item_g3', text: 'Study goal timer completed (≥ 2 hrs)', completed: false, order: 2 },
      { id: 'item_g4', text: 'Room tidied & water bottle filled', completed: false, order: 3 },
    ],
  },
  {
    id: 'chk_ib_prep',
    title: 'IB Exam Study Protocol',
    icon: 'GraduationCap',
    category: 'IB Prep',
    items: [
      { id: 'item_ib1', text: 'Review syllabus guide & assessment criteria', completed: false, order: 0 },
      { id: 'item_ib2', text: '1 timed past paper question session', completed: false, order: 1 },
      { id: 'item_ib3', text: 'German B vocabulary Anki flashcards', completed: false, order: 2 },
      { id: 'item_ib4', text: 'Mark scheme analysis & error log update', completed: false, order: 3 },
    ],
  },
];

export const DEFAULT_REWARDS: RewardItem[] = [
  { id: 'rew_1', title: '30 Extra Minutes Gaming', costXP: 50, description: 'Bonus gaming session without guilt', icon: 'Gamepad2', category: 'Gaming' },
  { id: 'rew_2', title: 'Watch a Movie / Episode', costXP: 100, description: 'Evening movie or anime binge night', icon: 'Film', category: 'Entertainment' },
  { id: 'rew_3', title: 'Favorite Food / Takeout', costXP: 250, description: 'Pizza, burger, or favorite takeout reward', icon: 'Pizza', category: 'Food' },
  { id: 'rew_4', title: 'Guilt-Free Lazy Sunday Morning', costXP: 150, description: 'Sleep in late with zero study pressure', icon: 'Coffee', category: 'Relax' },
  { id: 'rew_5', title: 'New Game / DLC Purchase', costXP: 800, description: 'Unlock a new game purchase reward', icon: 'Sparkles', category: 'Gaming' },
];

export const DEFAULT_ACHIEVEMENTS: Achievement[] = [
  { id: 'ach_first_study', title: 'First Study Session', description: 'Log your first focused study timer block', icon: 'BookOpen', xpReward: 25, requirementType: 'study_hours', requirementValue: 0.5 },
  { id: 'ach_streak_3', title: '3-Day Lock-In Streak', description: 'Maintain a 3-day continuous activity streak', icon: 'Flame', xpReward: 50, requirementType: 'streak', requirementValue: 3 },
  { id: 'ach_streak_7', title: '7 Day Streak', description: 'Maintain a solid 7-day continuous productivity streak', icon: 'Zap', xpReward: 100, requirementType: 'streak', requirementValue: 7 },
  { id: 'ach_study_10h', title: '10 Hours Studied', description: 'Accumulate 10 total hours in the study timer', icon: 'Brain', xpReward: 150, requirementType: 'study_hours', requirementValue: 10 },
  { id: 'ach_tasks_50', title: '50 Tasks Completed', description: 'Complete 50 total academic and productivity tasks', icon: 'CheckCircle2', xpReward: 200, requirementType: 'tasks_count', requirementValue: 50 },
  { id: 'ach_quiz_master', title: 'Quiz Master', description: 'Score 100% on 3 AI-generated practice quizzes', icon: 'Award', xpReward: 120, requirementType: 'tasks_count', requirementValue: 3 },
  { id: 'ach_discord_7', title: '7 Days Discord-Free', description: 'One full week away from Discord distractions', icon: 'ShieldAlert', xpReward: 100, requirementType: 'discord_days', requirementValue: 7 },
  { id: 'ach_discord_30', title: '30-Day Lock-In Master', description: 'Complete the entire 30-day Discord break challenge!', icon: 'Crown', xpReward: 500, requirementType: 'discord_days', requirementValue: 30 },
  { id: 'ach_lvl_5', title: 'Rising Scholar', description: 'Reach Level 5 in Tyler Personal', icon: 'Award', xpReward: 150, requirementType: 'level', requirementValue: 5 },
];

export const DEFAULT_REMINDERS: ReminderItem[] = [];

export function getDefaultMicroHabits(todayStr: string): MicroHabit[] {
  return [
    {
      id: 'mh_finish_task',
      title: 'Finish at least 1 daily task',
      targetLabel: 'Auto-tracks tasks',
      category: 'Focus',
      completedDates: [],
      autoCompleteOnTask: true,
      createdAt: todayStr,
    },
    {
      id: 'mh_water',
      title: 'Drink 1 glass of water before studying',
      targetLabel: '1 min',
      category: 'Health',
      completedDates: [addDays(todayStr, -2), addDays(todayStr, -1)],
      autoCompleteOnTask: false,
      createdAt: todayStr,
    },
    {
      id: 'mh_flashcards',
      title: 'Review 5 flashcards or notes',
      targetLabel: '5 mins',
      category: 'Study',
      completedDates: [addDays(todayStr, -1)],
      autoCompleteOnTask: false,
      createdAt: todayStr,
    },
    {
      id: 'mh_desk',
      title: 'Clear desk & prep tomorrow bag',
      targetLabel: '2 mins',
      category: 'Personal',
      completedDates: [],
      autoCompleteOnTask: false,
      createdAt: todayStr,
    },
  ];
}

export function getDefaultExamEvents(todayStr: string): CalendarEvent[] {
  const todayYear = Number(todayStr.slice(0, 4)) || new Date().getFullYear();
  const midtermYear = todayStr > `${todayYear}-03-05` ? todayYear + 1 : todayYear;
  const eoyYear = todayStr > `${todayYear}-05-26` ? todayYear + 1 : todayYear;

  return [
    {
      id: `ev_midterm_${midtermYear}_03_03`,
      title: 'Midterm Exams — Day 1',
      date: `${midtermYear}-03-03`,
      startTime: '08:30',
      endTime: '15:30',
      category: 'exam',
      priority: 'urgent',
      reminder: true,
      description: `Midterm examination window (March 3–5, ${midtermYear})`,
      color: '#f43f5e',
    },
    {
      id: `ev_midterm_${midtermYear}_03_04`,
      title: 'Midterm Exams — Day 2',
      date: `${midtermYear}-03-04`,
      startTime: '08:30',
      endTime: '15:30',
      category: 'exam',
      priority: 'urgent',
      reminder: true,
      description: `Midterm examination window (March 3–5, ${midtermYear})`,
      color: '#f43f5e',
    },
    {
      id: `ev_midterm_${midtermYear}_03_05`,
      title: 'Midterm Exams — Day 3',
      date: `${midtermYear}-03-05`,
      startTime: '08:30',
      endTime: '15:30',
      category: 'exam',
      priority: 'urgent',
      reminder: true,
      description: `Final day of Midterm exams (March 3–5, ${midtermYear})`,
      color: '#f43f5e',
    },
    {
      id: `ev_eoy_${eoyYear}_05_24`,
      title: 'End-of-Year Exams — Day 1',
      date: `${eoyYear}-05-24`,
      startTime: '08:30',
      endTime: '15:30',
      category: 'exam',
      priority: 'urgent',
      reminder: true,
      description: `End-of-Year examination window (May 24–26, ${eoyYear})`,
      color: '#8b5cf6',
    },
    {
      id: `ev_eoy_${eoyYear}_05_25`,
      title: 'End-of-Year Exams — Day 2',
      date: `${eoyYear}-05-25`,
      startTime: '08:30',
      endTime: '15:30',
      category: 'exam',
      priority: 'urgent',
      reminder: true,
      description: `End-of-Year examination window (May 24–26, ${eoyYear})`,
      color: '#8b5cf6',
    },
    {
      id: `ev_eoy_${eoyYear}_05_26`,
      title: 'End-of-Year Exams — Day 3',
      date: `${eoyYear}-05-26`,
      startTime: '08:30',
      endTime: '15:30',
      category: 'exam',
      priority: 'urgent',
      reminder: true,
      description: `Final day of End-of-Year exams (May 24–26, ${eoyYear})`,
      color: '#8b5cf6',
    },
  ];
}

export function getInitialState(): AppState {
  const today = getTodayString();
  const tomorrow = addDays(today, 1);
  const nextWeek = addDays(today, 6);
  const examEvents = getDefaultExamEvents(today);

  const initialTasks: Task[] = [
    {
      id: 'task_ger_vocab',
      title: 'German B: Oral Presentation Script & Vocab',
      description: 'Finish draft for the German B environment & technology oral assessment',
      dueDate: today,
      time: '16:00',
      priority: 'urgent',
      status: 'in_progress',
      category: 'School',
      subjectId: 'sub_german',
      xpReward: 30,
      repeatType: 'none',
      completed: false,
      estimatedMinutes: 45,
      tags: ['Oral', 'Revision', 'IA Prep'],
      createdAt: today,
    },
    {
      id: 'task_bio_lab',
      title: 'Biology HL: Photosynthesis Rate Graph & Analysis',
      description: 'Plot chlorophyll absorbance curves and complete discussion section',
      dueDate: tomorrow,
      time: '18:00',
      priority: 'high',
      status: 'not_started',
      category: 'School',
      subjectId: 'sub_biology',
      xpReward: 25,
      repeatType: 'none',
      completed: false,
      estimatedMinutes: 60,
      tags: ['Lab Report', 'Data'],
      createdAt: today,
    },
    {
      id: 'task_math_ai',
      title: 'Mathematics: Calculus Problem Set #4',
      description: 'Optimisation modeling problems 1 through 8',
      dueDate: tomorrow,
      time: '15:30',
      priority: 'medium',
      status: 'not_started',
      category: 'School',
      subjectId: 'sub_math',
      xpReward: 20,
      repeatType: 'none',
      completed: false,
      estimatedMinutes: 50,
      tags: ['Calculus', 'Homework'],
      createdAt: today,
    },
    {
      id: 'task_eng_essay',
      title: 'English A: Comparative Essay Outline',
      description: 'Compare theme of power dynamics in chosen literary works',
      dueDate: nextWeek,
      time: '20:00',
      priority: 'medium',
      status: 'not_started',
      category: 'School',
      subjectId: 'sub_english',
      xpReward: 35,
      repeatType: 'none',
      completed: false,
      estimatedMinutes: 75,
      tags: ['Essay', 'Literature'],
      createdAt: today,
    },
    {
      id: 'task_pol_case',
      title: 'Global Politics: Case Study Brief on Climate Treaties',
      description: 'Summarize sovereignty vs global governance conflicts',
      dueDate: today,
      time: '12:00',
      priority: 'high',
      status: 'completed',
      category: 'School',
      subjectId: 'sub_politics',
      xpReward: 25,
      repeatType: 'none',
      completed: true,
      completedDates: [today],
      estimatedMinutes: 30,
      tags: ['Case Study'],
      createdAt: today,
    },
  ];

  const initialEvents: CalendarEvent[] = [
    {
      id: 'ev_ger_test',
      title: 'German B Listening & Reading Test',
      date: addDays(today, 3),
      startTime: '09:00',
      endTime: '10:30',
      category: 'exam',
      priority: 'urgent',
      reminder: true,
      description: 'Covers Units 3 and 4 vocabulary & grammatical structures',
      color: '#f59e0b',
    },
    {
      id: 'ev_bio_quiz',
      title: 'Biology HL Photosynthesis & Respiration Assessment',
      date: addDays(today, 5),
      startTime: '11:15',
      endTime: '12:30',
      category: 'exam',
      priority: 'high',
      reminder: true,
      description: 'Paper 1 & Paper 2 style data analysis questions',
      color: '#10b981',
    },
    {
      id: 'ev_math_study',
      title: 'Math Calculus Deep-Dive Study Session',
      date: today,
      startTime: '17:00',
      endTime: '18:15',
      category: 'study',
      priority: 'medium',
      reminder: true,
      description: '45-min focus block on integration and curve sketching',
      color: '#6366f1',
    },
  ];

  const initialStudySessions: StudySession[] = [
    {
      id: 'sess_seed_1',
      timestamp: Date.now() - 1000 * 60 * 60 * 2,
      date: today,
      subjectId: 'sub_german',
      durationMinutes: 45,
      notes: 'German B oral rehearsal & vocab flashcards (offline study)',
      xpEarned: 20,
      method: 'manual',
      loggedWithoutTimer: true,
    },
    {
      id: 'sess_seed_2',
      timestamp: Date.now() - 1000 * 60 * 60 * 24,
      date: addDays(today, -1),
      subjectId: 'sub_politics',
      durationMinutes: 60,
      notes: 'Global Politics HL case study research & treaties',
      xpEarned: 25,
      method: 'timer',
      loggedWithoutTimer: false,
    },
    {
      id: 'sess_seed_3',
      timestamp: Date.now() - 1000 * 60 * 60 * 28,
      date: addDays(today, -1),
      subjectId: 'sub_design',
      durationMinutes: 40,
      notes: 'Design Technology CAD sketches & ergonomics layout without timer',
      xpEarned: 15,
      method: 'manual',
      loggedWithoutTimer: true,
    },
    {
      id: 'sess_seed_4',
      timestamp: Date.now() - 1000 * 60 * 60 * 50,
      date: addDays(today, -2),
      subjectId: 'sub_math',
      durationMinutes: 50,
      notes: 'Math AI calculus integration & optimization practice',
      xpEarned: 20,
      method: 'timer',
      loggedWithoutTimer: false,
    },
    {
      id: 'sess_seed_5',
      timestamp: Date.now() - 1000 * 60 * 60 * 75,
      date: addDays(today, -3),
      subjectId: 'sub_music',
      durationMinutes: 70,
      notes: 'Music HL score analysis and contemporary music maker track without timer',
      xpEarned: 30,
      method: 'manual',
      loggedWithoutTimer: true,
    },
    {
      id: 'sess_seed_6',
      timestamp: Date.now() - 1000 * 60 * 60 * 120,
      date: addDays(today, -5),
      subjectId: 'sub_english',
      durationMinutes: 60,
      notes: 'English A comparative essay thesis & textual evidence',
      xpEarned: 25,
      method: 'timer',
      loggedWithoutTimer: false,
    },
    {
      id: 'sess_seed_7',
      timestamp: Date.now() - 1000 * 60 * 60 * 170,
      date: addDays(today, -7),
      subjectId: 'sub_politics',
      durationMinutes: 80,
      notes: 'Global Politics human rights treaties & sovereignty debate prep',
      xpEarned: 35,
      method: 'timer',
      loggedWithoutTimer: false,
    },
    {
      id: 'sess_seed_8',
      timestamp: Date.now() - 1000 * 60 * 60 * 220,
      date: addDays(today, -9),
      subjectId: 'sub_design',
      durationMinutes: 50,
      notes: 'Design HL user testing evaluation and physical prototype testing',
      xpEarned: 20,
      method: 'manual',
      loggedWithoutTimer: true,
    },
    {
      id: 'sess_seed_9',
      timestamp: Date.now() - 1000 * 60 * 60 * 290,
      date: addDays(today, -12),
      subjectId: 'sub_math',
      durationMinutes: 85,
      notes: 'Math AI statistics bivariate regression exercises',
      xpEarned: 35,
      method: 'timer',
      loggedWithoutTimer: false,
    },
    {
      id: 'sess_seed_10',
      timestamp: Date.now() - 1000 * 60 * 60 * 360,
      date: addDays(today, -15),
      subjectId: 'sub_german',
      durationMinutes: 45,
      notes: 'German B past paper listening & reading comprehension without timer',
      xpEarned: 20,
      method: 'manual',
      loggedWithoutTimer: true,
    },
    {
      id: 'sess_seed_11',
      timestamp: Date.now() - 1000 * 60 * 60 * 430,
      date: addDays(today, -18),
      subjectId: 'sub_music',
      durationMinutes: 60,
      notes: 'Music HL composition harmony draft and audio stems',
      xpEarned: 25,
      method: 'timer',
      loggedWithoutTimer: false,
    },
    {
      id: 'sess_seed_12',
      timestamp: Date.now() - 1000 * 60 * 60 * 530,
      date: addDays(today, -22),
      subjectId: 'sub_english',
      durationMinutes: 75,
      notes: 'English A guided textual analysis (Paper 1 practice offline)',
      xpEarned: 30,
      method: 'manual',
      loggedWithoutTimer: true,
    },
    {
      id: 'sess_seed_13',
      timestamp: Date.now() - 1000 * 60 * 60 * 620,
      date: addDays(today, -26),
      subjectId: 'sub_politics',
      durationMinutes: 90,
      notes: 'Global Politics HL mock exam revision block',
      xpEarned: 35,
      method: 'timer',
      loggedWithoutTimer: false,
    },
    {
      id: 'sess_seed_14',
      timestamp: Date.now() - 1000 * 60 * 60 * 690,
      date: addDays(today, -29),
      subjectId: 'sub_math',
      durationMinutes: 60,
      notes: 'Math AI modeling workbook revision',
      xpEarned: 25,
      method: 'timer',
      loggedWithoutTimer: false,
    },
  ];

  return {
    tasks: initialTasks,
    events: [...initialEvents, ...examEvents],
    subjects: DEFAULT_SUBJECTS,
    games: DEFAULT_GAMES,
    studySessions: initialStudySessions,
    gamingSessions: [],
    customChecklists: DEFAULT_CHECKLISTS,
    rewards: DEFAULT_REWARDS,
    redeemedRewards: [],
    achievements: DEFAULT_ACHIEVEMENTS,
    reminders: DEFAULT_REMINDERS,
    discordBreak: {
      startDate: today,
      targetDays: 30,
      checkIns: {},
      gtecWeekdays: [],
      gtecDates: {},
      gtecLogs: [],
    },
    xpTransactions: [],
    notes: [
      {
        id: 'note_bio_photo',
        title: 'Photosynthesis: Light-Dependent Reactions',
        subjectId: 'sub_biology',
        content: `# Photosynthesis: Light-Dependent Reactions\n\n## Location\nThylakoid membranes of chloroplasts.\n\n## Key Steps\n1. **Photoactivation:** Light absorbed by chlorophyll pigments in Photosystem II (P680) excites electrons.\n2. **Photolysis of Water:** $2H_2O \\rightarrow 4H^+ + 4e^- + O_2$. Replaces lost electrons in PSII.\n3. **Electron Transport Chain (ETC):** Electrons travel through plastoquinone and cytochrome complex, pumping protons ($H^+$) into the thylakoid lumen.\n4. **Chemiosmosis & ATP Synthesis:** Proton gradient drives ATP synthase to produce ATP from ADP + Pi.\n5. **NADP+ Reduction:** Photosystem I (P700) re-excites electrons, leading to the reduction of $NADP^+$ to $NADPH$ via ferredoxin.\n\n## Summary\nOutputs: ATP, NADPH, and Oxygen gas ($O_2$). Used directly in the Calvin cycle.`,
        tags: ['Biology', 'HL', 'Chloroplast', 'HighYield'],
        summary: 'Photoactivation in PSII and PSI generates ATP and NADPH via chemiosmosis, releasing oxygen from photolysis.',
        keyTakeaways: ['Occurs in thylakoid membrane', 'Photolysis provides replacement electrons', 'ATP and NADPH fuel Calvin cycle'],
        createdAt: today,
        updatedAt: today,
      },
      {
        id: 'note_ger_connectors',
        title: 'German B: High-Yield Connectors & Subordinating Conjunctions',
        subjectId: 'sub_german',
        content: `# German B Connectors for Oral & Written Production\n\n## Subordinating (Verb kicks to the end)\n- **weil** (because): *Ich lerne Deutsch, weil es nützlich ist.*\n- **obwohl** (although): *Obwohl es regnet, gehe ich spazieren.*\n- **dass** (that): *Ich glaube, dass wir gewinnen.*\n- **wenn** (if / when): *Wenn ich Zeit habe, helfe ich dir.*\n\n## Coordinating (Word order unchanged - position 0)\n- **denn** (for / because)\n- **aber** (but)\n- **oder** (or)\n- **und** (and)\n\n## Two-Part Connectors (Grade booster!)\n- **nicht nur ... sondern auch** (not only ... but also)\n- **einerseits ... andererseits** (on the one hand ... on the other hand)`,
        tags: ['German', 'Grammar', 'Connectors'],
        summary: 'Essential subordinating (verb to end) and coordinating German conjunctions for written essays and oral exams.',
        keyTakeaways: ['Weil, obwohl, dass send finite verb to final position', 'Denn, aber, und maintain normal word order', 'Use two-part connectors for top band marks'],
        createdAt: today,
        updatedAt: today,
      },
    ],
    journalEntries: [],
    microHabits: getDefaultMicroHabits(today),
    quizzes: [],
    quizAttempts: [],
    studyPlans: [],
    goals: [
      {
        id: 'goal_daily_study',
        title: 'Hit 2.5 Hours Daily Focus Study',
        targetMinutes: 150,
        currentMinutes: 45,
        deadline: today,
        completed: false,
      },
      {
        id: 'goal_german_mastery',
        title: 'Complete 5 German Oral Practice Drills',
        targetMinutes: 100,
        currentMinutes: 60,
        subjectId: 'sub_german',
        deadline: addDays(today, 4),
        completed: false,
      },
    ],
    jarvisLogs: [
      {
        id: 'log_init',
        timestamp: Date.now(),
        command: 'System Initialized',
        reply: 'Good day, Tyler. JARVIS is online and fully synchronized with your schedule, tasks, and study timer.',
        actionCount: 0,
        executedActions: ['System check complete'],
        isVoice: false,
      },
    ],
    settings: {
      profile: {
        name: 'Tyler',
        title: 'IB Grade 11 • Scholar & Gamer',
        avatarIcon: 'Crown',
        mainGoal: 'IB 40+ points & Master the 30-day Lock-In',
      },
      studyGoals: {
        dailyTargetMinutes: 150, // 2h 30m
        weeklyTargetMinutes: 900, // 15 hrs
      },
      gamingLimits: {
        defaultDailyLimitMinutes: 120, // 2h
      },
      xpRules: {
        xpPer25MinStudy: 10,
        xpPerTask: 20,
        xpPerDiscordDay: 25,
        xpPerDailyGoal: 15,
        baseLevelXp: 200,
        levelMultiplier: 1.2,
      },
      appearance: {
        theme: 'cyber',
        accentColor: '#6366f1',
        soundEnabled: true,
        compactView: false,
      },
      calendar: {
        defaultView: 'month',
        showTasksOnCalendar: true,
      },
      notifications: {
        enabled: true,
        browserNotifications: true,
        notifyBeforeMinutes: 15,
        soundAlert: true,
        voiceAnnounce: true,
        examStudyRemindersEnabled: true,
        examStudyReminderTime: '16:00',
      },
      jarvis: {
        wakeWordEnabled: true,
        speechVoice: 'JARVIS',
        autoSpeak: true,
        confirmDestructiveActions: true,
        voiceFeedbackEnabled: true,
        speechRate: 0.98,
        speechPitch: 1.0,
      },
    },
    currentXP: 180,
    totalXpEarned: 180,
    streakCount: 4,
    bestStreak: 4,
    lastActiveDate: today,
    brokenStreakDates: [],
    streakUpdatedAt: 0,
    seededExams2027: true,
  };
}

export function loadAppState(): AppState {
  if (typeof window === 'undefined') {
    return getInitialState();
  }
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    // Fallback to secondary local backup if primary is empty
    if (!raw) {
      raw = localStorage.getItem(STORAGE_BACKUP_KEY);
    }
    if (!raw) {
      const initial = getInitialState();
      saveAppState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as AppState;
    const defaultState = getInitialState();
    const today = getTodayString();
    const baseEvents = Array.isArray(parsed.events) ? parsed.events : defaultState.events;
    let mergedEvents = baseEvents;
    if (!parsed.seededExams2027) {
      const existingIds = new Set(baseEvents.map((e) => e.id));
      const missingExams = getDefaultExamEvents(today).filter((ev) => !existingIds.has(ev.id));
      if (missingExams.length > 0) {
        mergedEvents = [...baseEvents, ...missingExams];
      }
    }

    return {
      ...defaultState,
      ...parsed,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaultState.tasks,
      events: mergedEvents,
      subjects: Array.isArray(parsed.subjects) && parsed.subjects.length > 0
        ? parsed.subjects
        : defaultState.subjects,
      studySessions: Array.isArray(parsed.studySessions)
        ? parsed.studySessions
        : defaultState.studySessions,
      gamingSessions: Array.isArray(parsed.gamingSessions)
        ? parsed.gamingSessions
        : defaultState.gamingSessions,
      customChecklists: Array.isArray(parsed.customChecklists)
        ? parsed.customChecklists
        : defaultState.customChecklists,
      rewards: Array.isArray(parsed.rewards) ? parsed.rewards : defaultState.rewards,
      redeemedRewards: Array.isArray(parsed.redeemedRewards) ? parsed.redeemedRewards : defaultState.redeemedRewards,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : defaultState.achievements,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : defaultState.reminders,
      notes: Array.isArray(parsed.notes) ? parsed.notes : defaultState.notes,
      journalEntries: Array.isArray(parsed.journalEntries) ? parsed.journalEntries : [],
      microHabits: Array.isArray(parsed.microHabits)
        ? parsed.microHabits
        : defaultState.microHabits,
      quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : defaultState.quizzes,
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : defaultState.quizAttempts,
      studyPlans: Array.isArray(parsed.studyPlans) ? parsed.studyPlans : defaultState.studyPlans,
      goals: Array.isArray(parsed.goals) ? parsed.goals : defaultState.goals,
      jarvisLogs: Array.isArray(parsed.jarvisLogs) ? parsed.jarvisLogs : defaultState.jarvisLogs,
      settings: {
        ...defaultState.settings,
        ...(parsed.settings || {}),
        profile: {
          ...defaultState.settings.profile,
          ...(parsed.settings?.profile || {}),
        },
        studyGoals: {
          ...defaultState.settings.studyGoals,
          ...(parsed.settings?.studyGoals || {}),
        },
        gamingLimits: {
          ...defaultState.settings.gamingLimits,
          ...(parsed.settings?.gamingLimits || {}),
        },
        xpRules: {
          ...defaultState.settings.xpRules,
          ...(parsed.settings?.xpRules || {}),
        },
        appearance: {
          ...defaultState.settings.appearance,
          ...(parsed.settings?.appearance || {}),
        },
        calendar: {
          ...defaultState.settings.calendar,
          ...(parsed.settings?.calendar || {}),
        },
        notifications: {
          ...defaultState.settings.notifications,
          ...(parsed.settings?.notifications || {}),
        },
        jarvis: {
          ...defaultState.settings.jarvis,
          ...(parsed.settings?.jarvis || {}),
        },
      },
      discordBreak: {
        ...defaultState.discordBreak,
        ...(parsed.discordBreak || {}),
        gtecWeekdays: Array.isArray(parsed.discordBreak?.gtecWeekdays)
          ? parsed.discordBreak.gtecWeekdays
          : [],
        gtecDates: parsed.discordBreak?.gtecDates || {},
        gtecLogs: Array.isArray(parsed.discordBreak?.gtecLogs)
          ? parsed.discordBreak.gtecLogs
          : [],
      },
      currentXP: typeof parsed.currentXP === 'number' ? parsed.currentXP : defaultState.currentXP,
      totalXpEarned: typeof parsed.totalXpEarned === 'number' ? parsed.totalXpEarned : defaultState.totalXpEarned,
      streakCount: typeof parsed.streakCount === 'number' ? parsed.streakCount : defaultState.streakCount,
      bestStreak: typeof parsed.bestStreak === 'number'
        ? Math.max(parsed.bestStreak, typeof parsed.streakCount === 'number' ? parsed.streakCount : 0)
        : (typeof parsed.streakCount === 'number' ? parsed.streakCount : defaultState.streakCount),
      lastActiveDate: parsed.lastActiveDate !== undefined ? parsed.lastActiveDate : defaultState.lastActiveDate,
      brokenStreakDates: Array.isArray(parsed.brokenStreakDates) ? parsed.brokenStreakDates : [],
      streakUpdatedAt: typeof parsed.streakUpdatedAt === 'number' ? parsed.streakUpdatedAt : 0,
      seededExams2027: true,
      updatedAt: parsed.updatedAt || Date.now(),
    };
  } catch (err) {
    console.error('Error loading state from localStorage, trying backup:', err);
    try {
      const backupRaw = localStorage.getItem(STORAGE_BACKUP_KEY);
      if (backupRaw) {
        return JSON.parse(backupRaw) as AppState;
      }
    } catch {}
    return getInitialState();
  }
}

export function saveAppState(state: AppState): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const toSave: AppState = {
    ...state,
    updatedAt: state.updatedAt || now,
  };

  try {
    const json = JSON.stringify(toSave);
    // 1. Primary synchronous localStorage write (0ms access for next instant page load)
    localStorage.setItem(STORAGE_KEY, json);
    
    // 2. Secondary redundant local backup (safely guarded)
    try {
      localStorage.setItem(STORAGE_BACKUP_KEY, json);
    } catch {}

    // 3. Timestamp key for immediate UI confirmation
    localStorage.setItem(STORAGE_LAST_SAVED_KEY, String(now));
  } catch (err) {
    console.warn('LocalStorage save warning (Quota exceeded or restricted). Continuing to IndexedDB:', err);
  }

  // 4. Asynchronous IndexedDB write to computer hard drive (gigabyte capacity, persists across Chrome closures)
  saveToComputerIndexedDB(toSave).catch((err) => {
    console.warn('IndexedDB auto-save background notice:', err);
  });

  // 5. Broadcast to any other open Google Chrome tabs so all tabs stay synced
  if (crossTabChannel) {
    try {
      crossTabChannel.postMessage({
        type: 'LOCAL_AUTOSAVE',
        updatedAt: now,
      });
    } catch {}
  }
}

export function getLastAutosaveTimestamp(): number {
  if (typeof window === 'undefined') return Date.now();
  try {
    const val = localStorage.getItem(STORAGE_LAST_SAVED_KEY);
    return val ? parseInt(val, 10) : Date.now();
  } catch {
    return Date.now();
  }
}

/**
 * Requests persistent storage from modern browsers so the operating system
 * and browser will never purge local data during disk space cleanups.
 */
export async function requestPersistentBrowserStorage(): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.storage || !navigator.storage.persist) {
    return false;
  }
  try {
    const isAlreadyPersisted = await navigator.storage.persisted();
    if (isAlreadyPersisted) {
      return true;
    }
    const isPersisted = await navigator.storage.persist();
    return isPersisted;
  } catch (e) {
    console.warn('Persistent storage request notice:', e);
    return false;
  }
}

export function calculateLevel(xp: number, baseLevelXp = 200, multiplier = 1.2): { level: number; currentLevelXp: number; nextLevelXp: number; progressPercent: number } {
  let level = 1;
  let accumulatedXp = 0;
  let requiredForCurrentLevel = baseLevelXp;

  while (xp >= accumulatedXp + requiredForCurrentLevel) {
    accumulatedXp += requiredForCurrentLevel;
    level++;
    requiredForCurrentLevel = Math.round(baseLevelXp * Math.pow(multiplier, level - 1));
  }

  const currentLevelXp = xp - accumulatedXp;
  const nextLevelXp = requiredForCurrentLevel;
  const progressPercent = Math.min(100, Math.max(0, Math.round((currentLevelXp / nextLevelXp) * 100)));

  return {
    level,
    currentLevelXp,
    nextLevelXp,
    progressPercent,
  };
}

export function exportDataAsJSON(state: AppState): void {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `tyler_personal_stuff_backup_${getTodayString()}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}
