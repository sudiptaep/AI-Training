/**
 * Study progress, kept in this browser's localStorage. Nothing leaves the machine.
 *
 *   const progress = useProgress();          // re-renders when progress changes
 *   recordAnswer(questionId, true);
 *   sectionMastery(progress, "module-04");   // { total, answered, correct, percent }
 */
import { useSyncExternalStore } from "react";
import { questions, questionsFor, type SectionId } from "./content.ts";

export type QuizRecord = {
  attempts: number;
  correct: number;
  /** Result of the most recent attempt. */
  lastCorrect: boolean;
  lastAt: number;
};

export type QuizSession = {
  at: number;
  /** Human label for what was practised, e.g. "Module 4 — RAG architecture" or "All sections". */
  scope: string;
  total: number;
  correct: number;
  /** Seconds taken, when the session was timed. */
  seconds?: number;
};

export type Progress = {
  version: 1;
  /** Per quiz question id. */
  quiz: Record<string, QuizRecord>;
  /** Interview question ids the learner has answered out loud, with the time they marked it. */
  practised: Record<string, number>;
  /** Most recent first, capped at 30. */
  sessions: QuizSession[];
  /** Last handbook section opened, for "Continue". */
  lastSection?: SectionId;
};

const KEY = "architect-prep:progress:v1";
const empty = (): Progress => ({ version: 1, quiz: {}, practised: {}, sessions: [] });

function read(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Progress;
    return parsed && parsed.version === 1 ? { ...empty(), ...parsed } : empty();
  } catch {
    return empty();
  }
}

let state: Progress = read();
const listeners = new Set<() => void>();

function commit(next: Progress) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or unavailable: progress stays in memory for this visit */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Another tab saved progress (or cleared the storage). This tab takes it up at once, whether or not anything is
// listening: otherwise its next save would be built on a stale copy and undo the other tab's work.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY && event.key !== null) return;
    state = read();
    listeners.forEach((listener) => listener());
  });
}

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, () => state);
}

export function getProgress(): Progress {
  return state;
}

/* ---- Mutations ---- */

export function recordAnswer(questionId: string, correct: boolean) {
  const previous = state.quiz[questionId];
  commit({
    ...state,
    quiz: {
      ...state.quiz,
      [questionId]: {
        attempts: (previous?.attempts ?? 0) + 1,
        correct: (previous?.correct ?? 0) + (correct ? 1 : 0),
        lastCorrect: correct,
        lastAt: Date.now(),
      },
    },
  });
}

export function recordSession(session: Omit<QuizSession, "at">) {
  commit({ ...state, sessions: [{ ...session, at: Date.now() }, ...state.sessions].slice(0, 30) });
}

export function setPractised(interviewQuestionId: string, practised: boolean) {
  const next = { ...state.practised };
  if (practised) next[interviewQuestionId] = Date.now();
  else delete next[interviewQuestionId];
  commit({ ...state, practised: next });
}

export function setLastSection(id: SectionId) {
  if (state.lastSection !== id) commit({ ...state, lastSection: id });
}

export function resetProgress() {
  commit(empty());
}

/** Clears quiz answers and sessions only. Practised interview questions and the reading place stay. */
export function resetQuizProgress() {
  commit({ ...state, quiz: {}, sessions: [] });
}

/* ---- Selectors ---- */

export type Mastery = {
  /** Questions in the bank for this scope. */
  total: number;
  /** Questions attempted at least once. */
  answered: number;
  /** Questions whose most recent attempt was right. */
  correct: number;
  /** correct / total as 0-100, or null when the scope has no questions. */
  percent: number | null;
};

function mastery(ids: string[], progress: Progress): Mastery {
  let answered = 0;
  let correct = 0;
  for (const id of ids) {
    const record = progress.quiz[id];
    if (!record) continue;
    answered++;
    if (record.lastCorrect) correct++;
  }
  return { total: ids.length, answered, correct, percent: ids.length ? Math.round((correct / ids.length) * 100) : null };
}

export function sectionMastery(progress: Progress, sectionId: SectionId): Mastery {
  return mastery(
    questionsFor(sectionId).map((q) => q.id),
    progress,
  );
}

export function overallMastery(progress: Progress): Mastery {
  return mastery(
    questions.map((q) => q.id),
    progress,
  );
}
