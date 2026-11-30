import { CalendarEvent, StudyGoal, StudyPlan, StudySession, Subject } from '../types';
import { addDays, getDaysDiff, getTodayString } from './dateUtils';

export interface ExamWindowInfo {
  id: string;
  label: string;
  shortLabel: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  daysUntil: number;
  isMidterm: boolean;
  isEndOfYear: boolean;
  eventIds: string[];
}

export interface SubjectStudyGap {
  subject: Subject;
  loggedMinutes: number;
  recent14DayMinutes: number;
  todayMinutes: number;
  targetMinutes: number;
  gapMinutes: number;
  completionPercent: number;
  recommendedSessionMinutes: number;
  dailyPaceNeededMinutes: number;
  priorityRank: number;
}

export interface ExamStudyAnalysis {
  today: string;
  examWindows: ExamWindowInfo[];
  nextExam: ExamWindowInfo | null;
  rankedSubjects: SubjectStudyGap[];
  topPrioritySubject: SubjectStudyGap | null;
  totalGapMinutes: number;
}

/**
 * Extracts active exam windows from stored CalendarEvents (including March 3-5 Midterms
 * and May 24-26 End-of-Year exams) and keeps chronological order relative to today.
 */
export function getExamWindowsFromEvents(events: CalendarEvent[], todayStr: string): ExamWindowInfo[] {
  const examEvents = events
    .filter((ev) => {
      if (!ev.date || ev.date < todayStr) return false;
      const cat = (ev.category || '').toLowerCase();
      const title = (ev.title || '').toLowerCase();
      return (
        cat === 'exam' ||
        cat === 'test' ||
        title.includes('midterm') ||
        title.includes('end-of-year') ||
        title.includes('end of year') ||
        title.includes('exam')
      );
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const windows: ExamWindowInfo[] = [];

  // Group Midterm window (March 3-5)
  const midtermEvents = examEvents.filter(
    (ev) => ev.id.startsWith('ev_midterm_') || ev.title.toLowerCase().includes('midterm')
  );
  if (midtermEvents.length > 0) {
    const startDate = midtermEvents[0].date;
    const endDate = midtermEvents[midtermEvents.length - 1].date;
    windows.push({
      id: 'exam_window_midterms',
      label: 'Midterm Exams (Mar 3–5)',
      shortLabel: 'Midterms · Mar 3–5',
      startDate,
      endDate,
      daysUntil: getDaysDiff(todayStr, startDate),
      isMidterm: true,
      isEndOfYear: false,
      eventIds: midtermEvents.map((e) => e.id),
    });
  }

  // Group End-of-Year window (May 24-26)
  const eoyEvents = examEvents.filter(
    (ev) =>
      ev.id.startsWith('ev_eoy_') ||
      ev.title.toLowerCase().includes('end-of-year') ||
      ev.title.toLowerCase().includes('end of year')
  );
  if (eoyEvents.length > 0) {
    const startDate = eoyEvents[0].date;
    const endDate = eoyEvents[eoyEvents.length - 1].date;
    windows.push({
      id: 'exam_window_eoy',
      label: 'End-of-Year Exams (May 24–26)',
      shortLabel: 'End-of-Year · May 24–26',
      startDate,
      endDate,
      daysUntil: getDaysDiff(todayStr, startDate),
      isMidterm: false,
      isEndOfYear: true,
      eventIds: eoyEvents.map((e) => e.id),
    });
  }

  // Include any custom user-added upcoming exam events not in the two grouped windows
  const groupedIds = new Set([...midtermEvents.map((e) => e.id), ...eoyEvents.map((e) => e.id)]);
  for (const ev of examEvents) {
    if (groupedIds.has(ev.id)) continue;
    windows.push({
      id: `exam_event_${ev.id}`,
      label: ev.title,
      shortLabel: ev.title,
      startDate: ev.date,
      endDate: ev.date,
      daysUntil: getDaysDiff(todayStr, ev.date),
      isMidterm: false,
      isEndOfYear: false,
      eventIds: [ev.id],
    });
  }

  // Guarantee March 3-5 and May 24-26 exam windows are always evaluated even if custom events were removed
  const currentYear = Number(todayStr.slice(0, 4)) || new Date().getFullYear();
  if (!windows.some((w) => w.isMidterm)) {
    const midtermYear = todayStr > `${currentYear}-03-05` ? currentYear + 1 : currentYear;
    const startDate = `${midtermYear}-03-03`;
    windows.push({
      id: 'exam_window_midterms',
      label: 'Midterm Exams (Mar 3–5)',
      shortLabel: 'Midterms · Mar 3–5',
      startDate,
      endDate: `${midtermYear}-03-05`,
      daysUntil: getDaysDiff(todayStr, startDate),
      isMidterm: true,
      isEndOfYear: false,
      eventIds: [],
    });
  }
  if (!windows.some((w) => w.isEndOfYear)) {
    const eoyYear = todayStr > `${currentYear}-05-26` ? currentYear + 1 : currentYear;
    const startDate = `${eoyYear}-05-24`;
    windows.push({
      id: 'exam_window_eoy',
      label: 'End-of-Year Exams (May 24–26)',
      shortLabel: 'End-of-Year · May 24–26',
      startDate,
      endDate: `${eoyYear}-05-26`,
      daysUntil: getDaysDiff(todayStr, startDate),
      isMidterm: false,
      isEndOfYear: true,
      eventIds: [],
    });
  }

  return windows.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/**
 * Ranks Tyler's subjects by highest study time gap relative to exam readiness targets,
 * subject goals/plans, and peer subject study coverage.
 */
export function computeExamStudyPriorities(params: {
  events: CalendarEvent[];
  subjects: Subject[];
  studySessions: StudySession[];
  goals?: StudyGoal[];
  studyPlans?: StudyPlan[];
  weeklyTargetMinutes?: number;
  todayStr?: string;
}): ExamStudyAnalysis {
  const today = params.todayStr || getTodayString();
  const fourteenDaysAgo = addDays(today, -14);
  const examWindows = getExamWindowsFromEvents(params.events, today);
  const nextExam = examWindows[0] || null;
  const daysToNextExam = Math.max(1, nextExam?.daysUntil ?? 30);

  const sessionsBySubject = new Map<
    string,
    { total: number; recent14: number; today: number }
  >();

  for (const s of params.studySessions) {
    if (!s.subjectId) continue;
    const entry = sessionsBySubject.get(s.subjectId) || { total: 0, recent14: 0, today: 0 };
    const mins = Math.max(0, s.durationMinutes || 0);
    entry.total += mins;
    if (s.date >= fourteenDaysAgo && s.date <= today) entry.recent14 += mins;
    if (s.date === today) entry.today += mins;
    sessionsBySubject.set(s.subjectId, entry);
  }

  const maxLoggedMinutes = Math.max(
    0,
    ...params.subjects.map((sub) => sessionsBySubject.get(sub.id)?.total ?? 0)
  );

  // Per-subject benchmark derived from weekly study goal + HL/SL rigor + peer study max
  const subjectCount = Math.max(1, params.subjects.length);
  const weeklyPerSubject = Math.round((params.weeklyTargetMinutes || 900) / subjectCount);

  const rawList = params.subjects.map((subject) => {
    const stats = sessionsBySubject.get(subject.id) || { total: 0, recent14: 0, today: 0 };
    const subjectGoalMinutes = (params.goals || [])
      .filter((g) => g.subjectId === subject.id && !g.completed)
      .reduce((max, g) => Math.max(max, g.targetMinutes || 0), 0);

    const subjectPlanRemainingMinutes = (params.studyPlans || [])
      .filter((p) => p.subjectId === subject.id)
      .reduce(
        (sum, p) =>
          sum +
          p.sessions
            .filter((sess) => !sess.completed)
            .reduce((acc, sess) => acc + (sess.minutes || 0), 0),
        0
      );

    const levelMultiplier = subject.level === 'HL' ? 1.25 : 1.0;
    const baselineBenchmark = Math.max(
      Math.round(240 * levelMultiplier),
      Math.round(weeklyPerSubject * 2 * levelMultiplier),
      Math.round(maxLoggedMinutes * (subject.level === 'HL' ? 1.1 : 1.0))
    );

    const targetMinutes = Math.max(
      baselineBenchmark,
      subjectGoalMinutes,
      stats.total + subjectPlanRemainingMinutes
    );

    const gapMinutes = Math.max(0, targetMinutes - stats.total);
    const completionPercent =
      targetMinutes > 0 ? Math.min(100, Math.round((stats.total / targetMinutes) * 100)) : 100;

    // Recommend focused block length scaled by gap size and exam urgency
    const recommendedSessionMinutes =
      gapMinutes >= 180 || daysToNextExam <= 21
        ? 45
        : gapMinutes >= 90
        ? 35
        : 25;

    const dailyPaceNeededMinutes =
      gapMinutes > 0 ? Math.max(15, Math.ceil(gapMinutes / daysToNextExam)) : 0;

    return {
      subject,
      loggedMinutes: stats.total,
      recent14DayMinutes: stats.recent14,
      todayMinutes: stats.today,
      targetMinutes,
      gapMinutes,
      completionPercent,
      recommendedSessionMinutes,
      dailyPaceNeededMinutes,
      priorityRank: 0,
    };
  });

  // Sort by highest study time gap first, then lowest recent 14-day study, then lowest total logged
  const rankedSubjects = rawList
    .sort((a, b) => {
      if (b.gapMinutes !== a.gapMinutes) return b.gapMinutes - a.gapMinutes;
      if (a.recent14DayMinutes !== b.recent14DayMinutes) {
        return a.recent14DayMinutes - b.recent14DayMinutes;
      }
      return a.loggedMinutes - b.loggedMinutes;
    })
    .map((item, idx) => ({
      ...item,
      priorityRank: idx + 1,
    }));

  const totalGapMinutes = rankedSubjects.reduce((sum, s) => sum + s.gapMinutes, 0);

  return {
    today,
    examWindows,
    nextExam,
    rankedSubjects,
    topPrioritySubject: rankedSubjects[0] || null,
    totalGapMinutes,
  };
}
