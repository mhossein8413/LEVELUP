import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================
   Constants
========================================= */

const STORAGE_KEY = "levelup.focus.sessions";

const TIMER_MODES = {
  focus: {
    id: "focus",
    label: "پومودورو (تمرکز)",
    shortLabel: "تمرکز",
    durationMinutes: 25,
    icon: "psychology",
  },

  shortBreak: {
    id: "shortBreak",
    label: "استراحت کوتاه (۵ دقیقه)",
    shortLabel: "استراحت کوتاه",
    durationMinutes: 5,
    icon: "coffee",
  },

  longBreak: {
    id: "longBreak",
    label: "استراحت طولانی (۱۵ دقیقه)",
    shortLabel: "استراحت طولانی",
    durationMinutes: 15,
    icon: "self_improvement",
  },
};

const TIME_PRESETS = [
  { minutes: 15, label: "۱۵ دقیقه", description: "سریع" },
  { minutes: 25, label: "۲۵ دقیقه", description: "استاندارد" },
  { minutes: 50, label: "۵۰ دقیقه", description: "تمرکز عمیق" },
];

const SUBJECTS = [
  {
    id: "study",
    label: "مطالعه و درس",
    icon: "menu_book",
  },
  {
    id: "code",
    label: "برنامه‌نویسی و کد",
    icon: "terminal",
  },
  {
    id: "reading",
    label: "مطالعه آزاد کتاب",
    icon: "auto_stories",
  },
  {
    id: "language",
    label: "یادگیری زبان",
    icon: "language",
  },
  {
    id: "writing",
    label: "نوشتن و تفکر خلاق",
    icon: "edit_note",
  },
];


/* =========================================
   Helpers
========================================= */

function readSavedSessions() {
  try {
    if (typeof window === "undefined") {
      return [];
    }

    const saved = window.localStorage.getItem(STORAGE_KEY);

    if (!saved) return [];

    const parsed = JSON.parse(saved);

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}


function getLocalDateKey(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}


function formatTime(seconds) {
  const safeSeconds = Math.max(0, seconds);

  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;

  const formattedMinutes = String(minutes).padStart(2, "0");
  const formattedSeconds = String(remainingSeconds).padStart(2, "0");

  return `${formattedMinutes}:${formattedSeconds}`;
}


function formatDuration(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  const parts = [];

  if (hours > 0) {
    parts.push(
      `${new Intl.NumberFormat("fa-IR").format(hours)} ساعت`
    );
  }

  if (minutes > 0 || hours === 0) {
    parts.push(
      `${new Intl.NumberFormat("fa-IR").format(minutes)} دقیقه`
    );
  }

  return parts.join(" و ");
}


function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR").format(value ?? 0);
}


function formatClockTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}


function formatPersianDate(value) {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    dateStyle: "full",
  }).format(value);
}


/* =========================================
   Reusable Components
========================================= */

function SectionTitle({
  icon,
  title,
  description,
}) {
  return (
    <div className="mb-5">
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-xl text-primary">
          {icon}
        </span>

        <h2 className="text-base font-extrabold text-on-surface">
          {title}
        </h2>
      </div>

      {description && (
        <p className="mt-2 text-xs leading-6 text-on-surface-variant">
          {description}
        </p>
      )}
    </div>
  );
}


function StatCard({
  icon,
  label,
  value,
  description,
  color = "primary",
}) {
  const colors = {
    primary: "bg-primary-fixed text-primary",
    secondary: "bg-secondary-container/40 text-secondary",
    tertiary: "bg-tertiary-fixed text-tertiary",
  };

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-on-surface-variant">
            {label}
          </p>

          <p className="mt-2 text-lg font-extrabold text-on-surface sm:text-xl">
            {value}
          </p>

          <p className="mt-2 text-[10px] leading-5 text-on-surface-variant">
            {description}
          </p>
        </div>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            colors[color] || colors.primary
          }`}
        >
          <span className="material-symbols-outlined text-xl">
            {icon}
          </span>
        </div>
      </div>
    </div>
  );
}


/* =========================================
   Custom Duration Modal
========================================= */

function CustomDurationModal({
  open,
  value,
  onChange,
  onClose,
  onSubmit,
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-duration-title"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="custom-duration-title"
              className="text-lg font-extrabold text-on-surface"
            >
              تنظیم زمان دلخواه
            </h2>

            <p className="mt-1 text-xs text-on-surface-variant">
              مدت جلسه تمرکز را مشخص کن.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>
        </div>

        <div className="mt-6">
          <label
            htmlFor="custom-focus-minutes"
            className="mb-2 block text-xs font-bold text-on-surface"
          >
            مدت زمان به دقیقه
          </label>

          <input
            id="custom-focus-minutes"
            type="number"
            min="1"
            max="180"
            required
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="w-full rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3 text-sm font-bold text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
            placeholder="مثلاً ۴۰"
          />

          <p className="mt-2 text-[10px] leading-5 text-on-surface-variant">
            حداقل ۱ و حداکثر ۱۸۰ دقیقه
          </p>
        </div>

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-surface-container-low px-4 py-3 text-xs font-bold text-on-surface-variant transition hover:bg-surface-container"
          >
            انصراف
          </button>

          <button
            type="submit"
            className="flex-1 rounded-xl bg-primary px-4 py-3 text-xs font-bold text-white transition hover:bg-primary-container"
          >
            اعمال زمان
          </button>
        </div>
      </form>
    </div>
  );
}


/* =========================================
   Completion Modal
========================================= */

function CompletionModal({
  completion,
  onClose,
  onNext,
}) {
  if (!completion) return null;

  const isFocus = completion.mode === "focus";

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="completion-title"
      >
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-secondary-container/40 text-secondary">
          <span className="material-symbols-outlined text-5xl">
            {isFocus ? "workspace_premium" : "self_improvement"}
          </span>
        </div>

        <h2
          id="completion-title"
          className="mt-5 text-xl font-extrabold text-on-surface"
        >
          {isFocus
            ? "جلسه تمرکز تکمیل شد!"
            : "زمان استراحت به پایان رسید!"}
        </h2>

        <p className="mt-3 text-sm leading-7 text-on-surface-variant">
          {isFocus
            ? `آفرین! ${completion.subjectLabel} را به مدت ${formatNumber(completion.durationMinutes)} دقیقه با موفقیت به پایان رساندی.`
            : "حالا می‌توانی با انرژی بیشتر به جلسه تمرکز بعدی برگردی."}
        </p>

        {isFocus && (
          <div className="mt-5 rounded-xl bg-primary-fixed/40 p-4">
            <p className="text-xs text-on-surface-variant">
              زمان تمرکز این جلسه
            </p>

            <p className="mt-2 text-2xl font-extrabold text-primary">
              {formatNumber(completion.durationMinutes)} دقیقه
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={onNext}
            className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition hover:bg-primary-container"
          >
            {isFocus
              ? "شروع استراحت کوتاه"
              : "بازگشت به تمرکز"}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-surface-container-low px-4 py-3 text-xs font-bold text-on-surface-variant transition hover:bg-surface-container"
          >
            فعلاً بستن
          </button>
        </div>
      </section>
    </div>
  );
}


/* =========================================
   Session History Item
========================================= */

function SessionHistoryItem({ session }) {
  const subject =
    SUBJECTS.find((item) => item.id === session.subjectId);

  return (
    <article className="flex flex-col justify-between gap-4 rounded-2xl bg-surface-container-low p-4 transition hover:bg-surface-container sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
          <span className="material-symbols-outlined text-2xl">
            {subject?.icon || "psychology"}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-on-surface">
              {session.subjectLabel || subject?.label || "جلسه تمرکز"}
            </h3>

            <span className="rounded-md bg-primary-fixed px-2 py-1 text-[10px] font-bold text-primary">
              {formatNumber(
                Math.round(session.durationSeconds / 60)
              )}{" "}
              دقیقه
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-sm">
                schedule
              </span>

              {formatClockTime(session.startedAt)}
              {" تا "}
              {formatClockTime(session.completedAt)}
            </span>

            <span className="text-outline-variant">•</span>

            <span className="text-secondary">
              تکمیل‌شده
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end text-xs font-bold text-secondary sm:self-auto">
        <span className="material-symbols-outlined">
          check_circle
        </span>

        ثبت محلی
      </div>
    </article>
  );
}


/* =========================================
   Main Page
========================================= */

export default function FocusTimerPage() {
  /* ---------------------------------------
     Timer State
  --------------------------------------- */

  const [mode, setMode] = useState("focus");

  const [focusMinutes, setFocusMinutes] = useState(25);

  const [remainingSeconds, setRemainingSeconds] = useState(
    25 * 60
  );

  const [isRunning, setIsRunning] = useState(false);

  const [selectedSubject, setSelectedSubject] = useState("study");

  const [customModalOpen, setCustomModalOpen] = useState(false);

  const [customMinutes, setCustomMinutes] = useState("40");

  const [completionSummary, setCompletionSummary] = useState(null);

  const [fullscreen, setFullscreen] = useState(false);

  const [fullscreenError, setFullscreenError] = useState("");

  /* ---------------------------------------
     Session Storage State
  --------------------------------------- */

  const [sessions, setSessions] = useState(readSavedSessions);

  const [sessionsExpanded, setSessionsExpanded] = useState(false);

  /* ---------------------------------------
     Timer Refs
  --------------------------------------- */

  const deadlineRef = useRef(null);

  const activeSessionRef = useRef(null);

  const completionHandledRef = useRef(false);

  const remainingRef = useRef(remainingSeconds);


  /* ---------------------------------------
     Derived Values
  --------------------------------------- */

  const todayKey = getLocalDateKey(new Date());

  const todaySessions = useMemo(() => {
    return sessions.filter(
      (session) =>
        getLocalDateKey(session.completedAt) === todayKey
    );
  }, [sessions, todayKey]);

  const totalFocusSeconds = useMemo(() => {
    return todaySessions.reduce(
      (total, session) => total + (session.durationSeconds || 0),
      0
    );
  }, [todaySessions]);

  const completedFocusSessions = todaySessions.length;

  const currentMode = TIMER_MODES[mode];

  const totalDurationSeconds =
    mode === "focus"
      ? focusMinutes * 60
      : currentMode.durationMinutes * 60;

  const progress =
    totalDurationSeconds > 0
      ? 1 - remainingSeconds / totalDurationSeconds
      : 0;

  const circumference = 2 * Math.PI * 112;

  const strokeOffset =
    circumference * (1 - progress);

  const selectedSubjectInfo =
    SUBJECTS.find((item) => item.id === selectedSubject) ||
    SUBJECTS[0];

  const displayedSessions = sessionsExpanded
    ? todaySessions
    : todaySessions.slice(0, 5);


  /* ---------------------------------------
     Persist Sessions Locally
  --------------------------------------- */

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(sessions.slice(0, 100))
      );
    } catch {
      // Ignore local storage failures.
    }
  }, [sessions]);


  /* ---------------------------------------
     Keep Remaining Ref in Sync
  --------------------------------------- */

  useEffect(() => {
    remainingRef.current = remainingSeconds;
  }, [remainingSeconds]);


  /* ---------------------------------------
     Timer Completion
  --------------------------------------- */

  const finishTimer = useCallback(() => {
    if (completionHandledRef.current) return;

    completionHandledRef.current = true;

    deadlineRef.current = null;

    remainingRef.current = 0;

    setRemainingSeconds(0);

    setIsRunning(false);

    setCompletedAtSafely();
  }, []);


  /*
   * Keep completion timestamp in state without
   * triggering completion more than once.
   */
  const [completedAt, setCompletedAt] = useState(null);

  function setCompletedAtSafely() {
    setCompletedAt(Date.now());
  }


  /* ---------------------------------------
     Countdown Engine
  --------------------------------------- */

  useEffect(() => {
    if (!isRunning) return undefined;

    const tick = () => {
      const deadline = deadlineRef.current;

      if (!deadline) return;

      const next = Math.max(
        0,
        Math.ceil((deadline - Date.now()) / 1000)
      );

      if (next !== remainingRef.current) {
        remainingRef.current = next;
        setRemainingSeconds(next);
      }

      if (next === 0) {
        finishTimer();
      }
    };

    tick();

    const intervalId = window.setInterval(tick, 250);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isRunning, finishTimer]);


  /* ---------------------------------------
     Handle Completed Sessions
  --------------------------------------- */

  useEffect(() => {
    if (!completedAt) return;

    const activeSession = activeSessionRef.current;

    if (!activeSession) return;

    const completedSession = {
      id: `${completedAt}`,
      mode: activeSession.mode,
      subjectId: activeSession.subjectId,
      subjectLabel: activeSession.subjectLabel,
      durationSeconds: activeSession.durationSeconds,
      startedAt: new Date(activeSession.startedAt).toISOString(),
      completedAt: new Date(completedAt).toISOString(),
    };

    if (activeSession.mode === "focus") {
      setSessions((previous) => [
        completedSession,
        ...previous,
      ].slice(0, 100));
    }

    setCompletionSummary({
      mode: activeSession.mode,
      subjectLabel: activeSession.subjectLabel,
      durationMinutes: activeSession.durationSeconds / 60,
    });

    activeSessionRef.current = null;
  }, [completedAt]);


  /* ---------------------------------------
     Fullscreen State
  --------------------------------------- */

  useEffect(() => {
    const handleFullscreenChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener(
      "fullscreenchange",
      handleFullscreenChange
    );

    return () => {
      document.removeEventListener(
        "fullscreenchange",
        handleFullscreenChange
      );
    };
  }, []);


  /* ---------------------------------------
     Timer Controls
  --------------------------------------- */

  const startTimer = () => {
    if (remainingSeconds <= 0) {
      return;
    }

    if (!activeSessionRef.current) {
      completionHandledRef.current = false;

      const durationMinutes =
        mode === "focus"
          ? focusMinutes
          : currentMode.durationMinutes;

      activeSessionRef.current = {
        mode,
        subjectId: selectedSubject,
        subjectLabel: selectedSubjectInfo.label,
        durationSeconds: durationMinutes * 60,
        startedAt: Date.now(),
      };
    }

    remainingRef.current = remainingSeconds;

    deadlineRef.current =
      Date.now() + remainingSeconds * 1000;

    setCompletedAt(null);

    setIsRunning(true);
  };


  const pauseTimer = () => {
    if (!isRunning) return;

    const deadline = deadlineRef.current;

    const next = deadline
      ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      : remainingSeconds;

    if (next <= 0) {
      finishTimer();
      return;
    }

    deadlineRef.current = null;

    remainingRef.current = next;

    setRemainingSeconds(next);

    setIsRunning(false);
  };


  const toggleTimer = () => {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  };


  const resetTimer = () => {
    deadlineRef.current = null;

    activeSessionRef.current = null;

    completionHandledRef.current = false;

    const duration =
      mode === "focus"
        ? focusMinutes * 60
        : currentMode.durationMinutes * 60;

    remainingRef.current = duration;

    setRemainingSeconds(duration);

    setIsRunning(false);

    setCompletedAt(null);

    setCompletionSummary(null);
  };


  const changeMode = (nextMode) => {
    if (!TIMER_MODES[nextMode]) return;

    deadlineRef.current = null;

    activeSessionRef.current = null;

    completionHandledRef.current = false;

    setIsRunning(false);

    setCompletedAt(null);

    setCompletionSummary(null);

    setMode(nextMode);

    const duration =
      nextMode === "focus"
        ? focusMinutes * 60
        : TIMER_MODES[nextMode].durationMinutes * 60;

    remainingRef.current = duration;

    setRemainingSeconds(duration);
  };


  const skipCurrentMode = () => {
    if (mode === "focus") {
      changeMode("shortBreak");
    } else {
      changeMode("focus");
    }
  };


  /* ---------------------------------------
     Presets and Custom Duration
  --------------------------------------- */

  const selectPreset = (minutes) => {
    if (isRunning || mode !== "focus") return;

    setFocusMinutes(minutes);

    const duration = minutes * 60;

    remainingRef.current = duration;

    setRemainingSeconds(duration);

    setCompletedAt(null);

    activeSessionRef.current = null;

    completionHandledRef.current = false;
  };


  const openCustomDuration = () => {
    if (isRunning || mode !== "focus") return;

    setCustomMinutes(String(focusMinutes));

    setCustomModalOpen(true);
  };


  const applyCustomDuration = (event) => {
    event.preventDefault();

    const value = Number(customMinutes);

    if (
      !Number.isInteger(value) ||
      value < 1 ||
      value > 180
    ) {
      return;
    }

    setFocusMinutes(value);

    setMode("focus");

    const duration = value * 60;

    remainingRef.current = duration;

    setRemainingSeconds(duration);

    setIsRunning(false);

    setCompletedAt(null);

    activeSessionRef.current = null;

    completionHandledRef.current = false;

    setCustomModalOpen(false);
  };


  /* ---------------------------------------
     Fullscreen Control
  --------------------------------------- */

  const toggleFullscreen = async () => {
    setFullscreenError("");

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      setFullscreenError(
        "حالت تمام‌صفحه در این مرورگر در دسترس نیست."
      );
    }
  };


  /* ---------------------------------------
     Completion Modal Controls
  --------------------------------------- */

  const closeCompletionModal = () => {
    setCompletionSummary(null);
  };


  const continueAfterCompletion = () => {
    if (completionSummary?.mode === "focus") {
      changeMode("shortBreak");
    } else {
      changeMode("focus");
    }
  };


  /* =========================================
     Render
  ========================================= */

  return (
    <div
      dir="rtl"
      className="mx-auto w-full max-w-7xl space-y-6"
    >

      {/* =================================
          Page Header
      ================================= */}

      <section className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-secondary-container/50 px-3 py-1 text-[11px] font-bold text-secondary">
            <span className="material-symbols-outlined text-base">
              spa
            </span>

            حالت تمرکز عمیق (Deep Focus)
          </span>

          <h1 className="text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl">
            اتاق تمرکز و یادگیری عمیق
          </h1>

          <p className="max-w-2xl text-sm leading-7 text-on-surface-variant">
            حواس‌پرتی‌ها را کنار بگذار، زمان مفیدت را ثبت کن
            و قدم‌به‌قدم تمرکز پایدارتری بساز.
          </p>
        </div>

        {/* Modes */}

        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 shadow-sm">
          {Object.values(TIMER_MODES).map((timerMode) => {
            const active = mode === timerMode.id;

            return (
              <button
                key={timerMode.id}
                type="button"
                disabled={isRunning}
                onClick={() => changeMode(timerMode.id)}
                aria-pressed={active}
                className={`rounded-xl px-3 py-2.5 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 sm:px-4 ${
                  active
                    ? "bg-primary text-white shadow-sm"
                    : "text-on-surface-variant hover:bg-surface-container-low"
                }`}
              >
                {timerMode.label}
              </button>
            );
          })}
        </div>
      </section>


      {/* =================================
          Main Workspace
      ================================= */}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">

        {/* Main Timer Column */}

        <div className="flex flex-col gap-5 lg:col-span-8">

          {/* =================================
              Timer Card
          ================================= */}

          <section className="relative overflow-hidden rounded-3xl bg-white p-5 shadow-sm sm:p-8">

            <div className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />

            <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-secondary-container/20 blur-3xl" />

            <div className="relative z-10">

              {/* Subject Selection */}

              <div className="mb-6 flex flex-col items-center gap-3">
                <p className="text-[11px] font-semibold text-on-surface-variant">
                  موضوع جلسه تمرکز
                </p>

                <div className="flex flex-wrap justify-center gap-2">
                  {SUBJECTS.map((subject) => {
                    const active =
                      selectedSubject === subject.id;

                    return (
                      <button
                        key={subject.id}
                        type="button"
                        disabled={isRunning || mode !== "focus"}
                        onClick={() => setSelectedSubject(subject.id)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? "bg-primary-fixed text-primary"
                            : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                        }`}
                      >
                        <span className="material-symbols-outlined text-base">
                          {subject.icon}
                        </span>

                        {subject.label}
                      </button>
                    );
                  })}
                </div>
              </div>


              {/* Phase Label */}

              <div className="mb-3 text-center">
                <span className="inline-flex items-center gap-2 rounded-full bg-secondary-container/40 px-4 py-1.5 text-[11px] font-bold text-secondary">
                  <span className="material-symbols-outlined text-base">
                    {currentMode.icon}
                  </span>

                  {isRunning
                    ? `${currentMode.shortLabel} در حال اجرا`
                    : remainingSeconds === 0
                      ? "زمان این مرحله به پایان رسیده"
                      : `آماده برای ${currentMode.shortLabel}`}
                </span>
              </div>


              {/* Circular Timer */}

              <div className="relative mx-auto flex h-64 w-64 items-center justify-center sm:h-80 sm:w-80">

                <svg
                  viewBox="0 0 260 260"
                  className="h-full w-full -rotate-90"
                  role="img"
                  aria-label={`پیشرفت تایمر ${Math.round(progress * 100)} درصد`}
                >
                  <circle
                    cx="130"
                    cy="130"
                    r="112"
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="10"
                    className="text-surface-container"
                  />

                  <circle
                    cx="130"
                    cy="130"
                    r="112"
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                    className="text-primary transition-[stroke-dashoffset] duration-300"
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs font-bold text-secondary">
                    {currentMode.shortLabel}
                  </span>

                  <div
                    className="my-2 select-none text-5xl font-extrabold tracking-tight text-on-surface sm:text-6xl"
                    aria-live="off"
                  >
                    {formatTime(remainingSeconds)}
                  </div>

                  <span className="text-[11px] text-on-surface-variant">
                    {mode === "focus"
                      ? `${formatNumber(focusMinutes)} دقیقه`
                      : `${formatNumber(currentMode.durationMinutes)} دقیقه`}
                  </span>
                </div>
              </div>


              {/* Progress Text */}

              <div className="mx-auto mt-3 max-w-xs">
                <div className="flex items-center justify-between text-[10px] text-on-surface-variant">
                  <span>پیشرفت جلسه</span>

                  <span className="font-bold text-primary">
                    {formatNumber(Math.round(progress * 100))}٪
                  </span>
                </div>

                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-primary to-primary-container transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, progress * 100))}%`,
                    }}
                  />
                </div>
              </div>


              {/* Presets */}

              {mode === "focus" && (
                <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                  {TIME_PRESETS.map((preset) => {
                    const active =
                      focusMinutes === preset.minutes;

                    return (
                      <button
                        key={preset.minutes}
                        type="button"
                        disabled={isRunning}
                        onClick={() => selectPreset(preset.minutes)}
                        className={`rounded-xl px-3 py-2 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? "bg-primary text-white shadow-sm"
                            : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                        }`}
                      >
                        {preset.label}
                        {" "}
                        <span className="opacity-70">
                          ({preset.description})
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={openCustomDuration}
                    className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-semibold text-on-surface-variant transition hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-base">
                      tune
                    </span>

                    تنظیم دلخواه
                  </button>
                </div>
              )}


              {/* Timer Controls */}

              <div className="mx-auto mt-7 flex w-full max-w-md items-center justify-center gap-3">

                {/* Reset */}

                <button
                  type="button"
                  onClick={resetTimer}
                  title="شروع مجدد دوره"
                  aria-label="شروع مجدد دوره"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface-container text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-2xl">
                    restart_alt
                  </span>
                </button>


                {/* Start / Pause */}

                <button
                  type="button"
                  disabled={remainingSeconds === 0}
                  onClick={toggleTimer}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-primary to-primary-container px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-primary/20 transition hover:shadow-primary/40 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-2xl">
                    {isRunning ? "pause" : "play_arrow"}
                  </span>

                  {isRunning
                    ? "مکث تایمر"
                    : remainingSeconds === 0
                      ? "پایان‌یافته"
                      : "شروع تمرکز 🚀"}
                </button>


                {/* Skip */}

                <button
                  type="button"
                  onClick={skipCurrentMode}
                  title="رفتن به مرحله بعد"
                  aria-label="رد کردن مرحله فعلی"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface-container text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-2xl">
                    skip_next
                  </span>
                </button>
              </div>


              {isRunning && (
                <p className="mt-4 text-center text-[10px] text-secondary">
                  تایمر در حال اجراست؛ برای تغییر موضوع یا مدت زمان،
                  ابتدا آن را متوقف کن.
                </p>
              )}

            </div>
          </section>


          {/* =================================
              Focus Environment
          ================================= */}

          <section className="flex flex-col justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-tertiary-fixed text-tertiary">
                <span className="material-symbols-outlined text-2xl">
                  headphones
                </span>
              </div>

              <div>
                <h2 className="text-sm font-extrabold text-on-surface">
                  محیط تمرکز
                </h2>

                <p className="mt-1 text-xs leading-6 text-on-surface-variant">
                  فضای کار را خلوت کن و اعلان‌های مزاحم را ببند.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-surface-container-low px-4 py-3 text-xs font-bold text-primary transition hover:bg-primary-fixed"
            >
              <span className="material-symbols-outlined text-lg">
                {fullscreen ? "fullscreen_exit" : "fullscreen"}
              </span>

              {fullscreen
                ? "خروج از تمام‌صفحه"
                : "ورود به حالت تمام‌صفحه"}
            </button>
          </section>

          {fullscreenError && (
            <p className="text-xs text-error">
              {fullscreenError}
            </p>
          )}

        </div>


        {/* =================================
            Sidebar: Stats and Focus Room
        ================================= */}

        <aside className="flex flex-col gap-5 lg:col-span-4">

          {/* Focus Room Card */}

          <section className="relative flex min-h-48 flex-col justify-end overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary-container to-tertiary p-6 text-white shadow-sm">
            <div className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />

            <div className="pointer-events-none absolute -bottom-16 right-1/3 h-40 w-40 rounded-full bg-secondary-container/20 blur-2xl" />

            <div className="relative z-10">
              <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold">
                محیط شخصی
              </span>

              <h2 className="mt-3 text-lg font-extrabold">
                منطقه بدون وقفه
              </h2>

              <p className="mt-2 text-xs leading-7 text-white/80">
                یک موضوع را انتخاب کن، زمان مشخصی به آن اختصاص بده
                و تا پایان جلسه روی همان کار بمان.
              </p>
            </div>
          </section>


          {/* Total Focus Today */}

          <StatCard
            icon="schedule"
            label="کل زمان تمرکز امروز"
            value={formatDuration(totalFocusSeconds)}
            description="مجموع جلسات تمرکز تکمیل‌شده روی این مرورگر"
            color="primary"
          />


          {/* Completed Sessions */}

          <StatCard
            icon="task_alt"
            label="دوره‌های تکمیل‌شده امروز"
            value={`${formatNumber(completedFocusSessions)} دوره`}
            description="تعداد جلسات تمرکز کامل‌شده"
            color="secondary"
          />


          {/* XP */}

          <StatCard
            icon="bolt"
            label="امتیاز تمرکز"
            value="—"
            description="ثبت XP پس از اتصال سیستم امتیازدهی"
            color="tertiary"
          />


          {/* Local Storage Notice */}

          <div className="rounded-2xl border border-outline-variant/50 bg-white p-4">
            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-lg text-primary">
                info
              </span>

              <p className="text-[10px] leading-6 text-on-surface-variant">
                سوابق جلسات در حافظه محلی همین مرورگر ذخیره می‌شوند.
                پاک‌کردن داده‌های مرورگر یا استفاده از دستگاه دیگر
                ممکن است این سوابق را در دسترس قرار ندهد.
              </p>
            </div>
          </div>

        </aside>
      </div>


      {/* =================================
          Today's Session History
      ================================= */}

      <section className="rounded-3xl bg-white p-5 shadow-sm sm:p-7">

        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-extrabold text-on-surface">
              سابقه جلسات تمرکز امروز
            </h2>

            <p className="mt-2 text-xs text-on-surface-variant">
              تاریخ: {formatPersianDate(new Date())}
            </p>
          </div>

          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-surface-container-low px-3 py-2 text-[10px] font-semibold text-on-surface-variant">
            <span className="material-symbols-outlined text-base">
              history
            </span>

            {formatNumber(todaySessions.length)} جلسه ثبت‌شده
          </span>
        </div>


        {todaySessions.length > 0 ? (
          <div className="space-y-3">
            {displayedSessions.map((session) => (
              <SessionHistoryItem
                key={session.id}
                session={session}
              />
            ))}

            {todaySessions.length > 5 && (
              <button
                type="button"
                onClick={() =>
                  setSessionsExpanded((previous) => !previous)
                }
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-surface-container-low px-4 py-3 text-xs font-bold text-primary transition hover:bg-primary-fixed"
              >
                {sessionsExpanded
                  ? "نمایش کمتر"
                  : "نمایش همه جلسات"}

                <span className="material-symbols-outlined text-lg">
                  {sessionsExpanded ? "expand_less" : "expand_more"}
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant px-5 py-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-fixed text-primary">
              <span className="material-symbols-outlined text-3xl">
                timer
              </span>
            </div>

            <h3 className="mt-4 text-sm font-extrabold text-on-surface">
              هنوز جلسه تمرکزی تکمیل نکرده‌ای
            </h3>

            <p className="mt-2 max-w-md text-xs leading-7 text-on-surface-variant">
              اولین جلسه تمرکز خودت را شروع کن.
              پس از پایان کامل تایمر، سابقه آن در این قسمت ثبت خواهد شد.
            </p>
          </div>
        )}

      </section>


      {/* =================================
          Motivational Message
      ================================= */}

      <section className="relative overflow-hidden rounded-3xl bg-surface-container-low p-6 text-center sm:p-8">
        <div className="pointer-events-none absolute -left-12 -bottom-12 h-48 w-48 rounded-full bg-primary-fixed/30 blur-2xl" />

        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-secondary-container/30 blur-2xl" />

        <div className="relative z-10 mx-auto max-w-2xl">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary shadow-sm">
            <span className="material-symbols-outlined text-2xl">
              format_quote
            </span>
          </div>

          <p className="mt-4 text-base font-extrabold leading-9 text-on-surface sm:text-lg">
            هر جلسه تمرکز، یک قدم کوچک به سمت هدف‌های بزرگ‌تر است.
          </p>

          <p className="mt-2 text-xs text-on-surface-variant">
            امروز فقط روی قدم بعدی تمرکز کن.
          </p>
        </div>
      </section>


      {/* =================================
          Modals
      ================================= */}

      <CustomDurationModal
        open={customModalOpen}
        value={customMinutes}
        onChange={setCustomMinutes}
        onClose={() => setCustomModalOpen(false)}
        onSubmit={applyCustomDuration}
      />

      <CompletionModal
        completion={completionSummary}
        onClose={closeCompletionModal}
        onNext={continueAfterCompletion}
      />

    </div>
  );
}