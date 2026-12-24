import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useActivityTypes } from "../../features/goals/hooks/useGoalsData";
import focusSessionService from "../../services/focusSessionService";

const SUBJECTS = [
  ["study", "مطالعه و درس", "menu_book"],
  ["code", "برنامه‌نویسی", "terminal"],
  ["reading", "مطالعه کتاب", "auto_stories"],
  ["language", "یادگیری زبان", "language"],
  ["writing", "نوشتن و تفکر", "edit_note"],
];
const PRESETS = [15, 25, 50, 90];
function n(value) { return Number(value || 0).toLocaleString("fa-IR"); }
function localDateKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function clock(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainder = safe % 60;
  return hours > 0 ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}` : `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}
function durationLabel(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h && m) return `${n(h)} ساعت و ${n(m)} دقیقه`;
  if (h) return `${n(h)} ساعت`;
  return `${n(m)} دقیقه`;
}
function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(date);
}
function getError(error) { return error?.response?.data?.message || error?.message || "عملیات تایمر ناموفق بود."; }

export default function FocusTimerPage() {
  const queryClient = useQueryClient();
  const today = localDateKey();
  const typesQuery = useActivityTypes();
  const sessionQuery = useQuery({
    queryKey: ["focus-sessions", today],
    queryFn: () => focusSessionService.getSessions({ page: 1, page_size: 20 }),
    staleTime: 5_000,
  });
  const durationTypes = useMemo(() => (typesQuery.data || []).filter((item) => item.tracking_mode === "duration"), [typesQuery.data]);
  const [activityTypeId, setActivityTypeId] = useState("");
  const [subjectId, setSubjectId] = useState("study");
  const [targetMinutes, setTargetMinutes] = useState(25);
  const [activeSession, setActiveSession] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(targetMinutes * 60);
  const [isPaused, setIsPaused] = useState(false);
  const [breakMode, setBreakMode] = useState(null);
  const [breakSeconds, setBreakSeconds] = useState(0);
  const completionStarted = useRef(false);
  const initializedSessionId = useRef(null);

  useEffect(() => {
    if (!activityTypeId && durationTypes.length) setActivityTypeId(durationTypes[0].id);
  }, [durationTypes, activityTypeId]);

  useEffect(() => {
    const session = sessionQuery.data?.active_session;
    if (!session) {
      if (initializedSessionId.current) {
        setActiveSession(null);
        setIsPaused(false);
      }
      initializedSessionId.current = null;
      return;
    }
    if (initializedSessionId.current !== session.id) {
      initializedSessionId.current = session.id;
      setActiveSession(session);
      setRemainingSeconds(Number(session.remaining_seconds ?? 0));
      setIsPaused(Boolean(session.is_paused));
      setTargetMinutes(Math.max(1, Math.round(Number(session.target_duration_seconds || 1500) / 60)));
      setActivityTypeId(session.activity_type_id || "");
      setSubjectId(session.subject_id || "study");
      completionStarted.current = false;
    }
  }, [sessionQuery.data?.active_session?.id, sessionQuery.data?.active_session]);

  const invalidateSessions = async () => {
    await queryClient.invalidateQueries({ queryKey: ["focus-sessions"] });
  };
  const startMutation = useMutation({
    mutationFn: () => focusSessionService.start({ activity_type_id: activityTypeId, target_duration_seconds: targetMinutes * 60, subject_id: subjectId }),
    onSuccess: async (response) => {
      const session = response.session;
      initializedSessionId.current = session.id;
      setActiveSession(session);
      setRemainingSeconds(Number(session.remaining_seconds ?? targetMinutes * 60));
      setIsPaused(false);
      setBreakMode(null);
      completionStarted.current = false;
      await invalidateSessions();
    },
  });
  const actionMutation = useMutation({
    mutationFn: ({ id, action }) => focusSessionService.action(id, action),
    onSuccess: async (response, variables) => {
      const session = response.session;
      if (variables.action === "pause") {
        setActiveSession(session);
        setRemainingSeconds(Number(session.remaining_seconds ?? Math.max(0, Number(session.target_duration_seconds) - Number(session.elapsed_seconds))));
        setIsPaused(true);
        setBreakMode(null);
      } else if (variables.action === "resume") {
        setActiveSession(session);
        setRemainingSeconds(Number(session.remaining_seconds ?? Math.max(0, Number(session.target_duration_seconds) - Number(session.elapsed_seconds))));
        setIsPaused(false);
        setBreakMode(null);
      } else if (variables.action === "complete" || variables.action === "cancel") {
        setActiveSession(null);
        setIsPaused(false);
        setRemainingSeconds(targetMinutes * 60);
        setBreakMode(null);
        initializedSessionId.current = null;
        completionStarted.current = false;
      }
      await invalidateSessions();
    },
    onError: (error, variables) => {
      if (variables.action === "complete") completionStarted.current = false;
      if (variables.action === "complete" && String(getError(error)).includes("ثانیه باقی مانده")) {
        window.setTimeout(() => setRemainingSeconds((value) => Math.max(0, value)), 1000);
      }
    },
  });

  const isFocusRunning = Boolean(activeSession && !isPaused);
  useEffect(() => {
    if (breakMode) {
      if (breakSeconds <= 0) {
        setBreakMode(null);
        return undefined;
      }
      const timer = window.setInterval(() => setBreakSeconds((value) => Math.max(0, value - 1)), 1000);
      return () => window.clearInterval(timer);
    }
    if (!isFocusRunning || remainingSeconds <= 0) return undefined;
    const timer = window.setInterval(() => setRemainingSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [breakMode, breakSeconds <= 0, isFocusRunning, remainingSeconds <= 0]);

  useEffect(() => {
    if (!isFocusRunning || remainingSeconds > 0 || completionStarted.current || !activeSession?.id) return;
    completionStarted.current = true;
    actionMutation.mutate({ id: activeSession.id, action: "complete" });
  }, [remainingSeconds, isFocusRunning, activeSession?.id]);

  const startBreak = (minutes) => {
    setBreakSeconds(minutes * 60);
    if (activeSession && !isPaused) {
      actionMutation.mutate(
        { id: activeSession.id, action: "pause" },
        { onSuccess: () => setBreakMode(minutes) }
      );
    } else {
      setBreakMode(minutes);
    }
  };

  const sessionHistory = sessionQuery.data?.sessions || [];
  const summary = sessionQuery.data?.summary || {};
  const displayedSeconds = breakMode ? breakSeconds : activeSession ? remainingSeconds : targetMinutes * 60;
  const totalTarget = breakMode ? breakMode * 60 : activeSession?.target_duration_seconds || targetMinutes * 60;
  const elapsed = breakMode ? Math.max(0, totalTarget - breakSeconds) : activeSession ? Math.max(0, totalTarget - remainingSeconds) : 0;
  const ringPercent = totalTarget > 0 ? Math.min(100, Math.max(0, (elapsed / totalTarget) * 100)) : 0;
  const mutationError = startMutation.error || actionMutation.error;

  return (
    <div dir="rtl" className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs font-semibold text-secondary">فضای تمرکز عمیق</p><h1 className="text-2xl font-extrabold text-on-surface sm:text-3xl">تایمر تمرکز</h1><p className="mt-2 text-sm text-on-surface-variant">جلسه‌های تمرکز در سرور ذخیره می‌شوند و با تکمیل، فعالیت و XP ثبت می‌شوند.</p></div><div className="rounded-xl bg-primary-fixed px-4 py-2 text-xs font-bold text-primary">{new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "full" }).format(new Date())}</div></section>

      {mutationError && <p className="rounded-xl bg-error-container/40 p-3 text-xs leading-6 text-on-error-container">{getError(mutationError)}</p>}
      {sessionQuery.isError && <p className="rounded-xl bg-error-container/40 p-3 text-xs text-on-error-container">{getError(sessionQuery.error)} <button onClick={() => sessionQuery.refetch()} className="font-bold underline">تلاش دوباره</button></p>}

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
        <div className="rounded-3xl bg-white p-5 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="material-symbols-outlined text-xl text-primary">{breakMode ? "coffee" : "psychology"}</span><span className="text-sm font-extrabold">{breakMode ? `استراحت ${breakMode} دقیقه‌ای` : activeSession ? (isPaused ? "جلسه متوقف‌شده" : "جلسه در حال اجرا") : "جلسه جدید تمرکز"}</span></div><span className={`rounded-full px-3 py-1 text-[10px] font-bold ${isFocusRunning ? "bg-secondary-container text-on-secondary-container" : "bg-surface-container text-on-surface-variant"}`}>{breakMode ? "استراحت" : isFocusRunning ? "در حال تمرکز" : activeSession ? "مکث" : "آماده شروع"}</span></div>
          <div className="relative mx-auto mt-8 flex h-64 w-64 items-center justify-center sm:h-72 sm:w-72">
            <svg viewBox="0 0 240 240" className="absolute inset-0 h-full w-full -rotate-90"><circle cx="120" cy="120" r="104" fill="none" stroke="currentColor" className="text-surface-container" strokeWidth="12" /><circle cx="120" cy="120" r="104" fill="none" stroke="currentColor" className="text-primary" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 104}`} strokeDashoffset={`${2 * Math.PI * 104 * (1 - ringPercent / 100)}`} style={{ transition: "stroke-dashoffset 1s linear" }} /></svg>
            <div className="text-center"><p className="font-mono text-5xl font-extrabold tracking-tight text-on-surface sm:text-6xl">{clock(displayedSeconds)}</p><p className="mt-3 text-xs text-on-surface-variant">{breakMode ? "زمان استراحت" : `مدت جلسه ${n(Math.floor(totalTarget / 60))} دقیقه`}</p>{activeSession && !breakMode && <p className="mt-1 text-[10px] text-outline">زمان فعال: {durationLabel(activeSession.elapsed_seconds + Math.max(0, Number(activeSession.remaining_seconds || 0) - remainingSeconds))}</p>}</div>
          </div>
          {!activeSession && !breakMode && (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className="col-span-2 space-y-2 sm:col-span-1"><span className="text-[11px] font-bold text-on-surface-variant">نوع فعالیت</span><select value={activityTypeId} onChange={(e) => setActivityTypeId(e.target.value)} className="w-full rounded-xl bg-surface-container-low px-3 py-3 text-xs outline-none">{durationTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="space-y-2"><span className="text-[11px] font-bold text-on-surface-variant">موضوع</span><select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-full rounded-xl bg-surface-container-low px-3 py-3 text-xs outline-none">{SUBJECTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label className="space-y-2"><span className="text-[11px] font-bold text-on-surface-variant">مدت (دقیقه)</span><input type="number" min="1" max="180" value={targetMinutes} onChange={(e) => setTargetMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 1)))} className="w-full rounded-xl bg-surface-container-low px-3 py-3 text-xs outline-none" /></label>
            </div>
          )}
          {!activeSession && !breakMode && <div className="mt-3 flex flex-wrap gap-2">{PRESETS.map((minutes) => <button key={minutes} type="button" onClick={() => setTargetMinutes(minutes)} className={`rounded-lg px-3 py-2 text-[10px] font-bold ${targetMinutes === minutes ? "bg-primary-fixed text-primary" : "bg-surface-container-low text-on-surface-variant"}`}>{n(minutes)} دقیقه</button>)}</div>}
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            {!activeSession && !breakMode && <button type="button" onClick={() => startMutation.mutate()} disabled={!activityTypeId || startMutation.isPending || typesQuery.isLoading} className="rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white disabled:opacity-40">{startMutation.isPending ? "در حال شروع..." : "شروع تمرکز"}</button>}
            {activeSession && !isPaused && !breakMode && <button type="button" onClick={() => actionMutation.mutate({ id: activeSession.id, action: "pause" })} disabled={actionMutation.isPending} className="rounded-xl bg-surface-container px-5 py-3 text-sm font-bold text-on-surface-variant">مکث</button>}
            {activeSession && isPaused && !breakMode && <button type="button" onClick={() => actionMutation.mutate({ id: activeSession.id, action: "resume" })} disabled={actionMutation.isPending} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white">ادامه</button>}
            {activeSession && !breakMode && <button type="button" onClick={() => { if (window.confirm("جلسه فعلی لغو شود؟ این جلسه به‌عنوان فعالیت تکمیل‌شده ثبت نمی‌شود.")) actionMutation.mutate({ id: activeSession.id, action: "cancel" }); }} disabled={actionMutation.isPending} className="rounded-xl border border-error/30 px-5 py-3 text-sm font-bold text-error">لغو جلسه</button>}
            {breakMode && <button type="button" onClick={() => setBreakMode(null)} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white">پایان استراحت</button>}
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2 border-t border-outline-variant/15 pt-4"><button type="button" onClick={() => startBreak(5)} disabled={Boolean(breakMode)} className="rounded-xl bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface-variant disabled:opacity-40">استراحت کوتاه · ۵ دقیقه</button><button type="button" onClick={() => startBreak(15)} disabled={Boolean(breakMode)} className="rounded-xl bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface-variant disabled:opacity-40">استراحت بلند · ۱۵ دقیقه</button></div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-sm font-extrabold">خلاصه امروز</h2><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-primary-fixed/40 p-3"><p className="text-[10px] text-primary">زمان تمرکز</p><p className="mt-1 text-lg font-extrabold text-primary">{durationLabel(summary.total_focus_seconds || 0)}</p></div><div className="rounded-xl bg-secondary-container/35 p-3"><p className="text-[10px] text-on-secondary-container">جلسات کامل</p><p className="mt-1 text-lg font-extrabold text-on-secondary-container">{n(summary.completed_sessions)}</p></div></div></div>
          <div className="rounded-2xl bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><h2 className="text-sm font-extrabold">جلسات اخیر</h2><button type="button" onClick={() => sessionQuery.refetch()} className="text-[10px] font-bold text-primary">به‌روزرسانی</button></div>
            {sessionQuery.isLoading ? <p className="mt-4 text-xs text-on-surface-variant">در حال دریافت...</p> : sessionHistory.length === 0 ? <p className="mt-4 text-xs text-on-surface-variant">هنوز جلسه تکمیل‌شده‌ای برای امروز ثبت نشده است.</p> : <div className="mt-3 space-y-3">{sessionHistory.map((session) => <div key={session.id} className="flex items-center justify-between gap-2 border-b border-outline-variant/15 pb-3 last:border-0"><div className="min-w-0"><p className="truncate text-xs font-bold text-on-surface">{session.title || session.activity_type_name}</p><p className="mt-1 text-[10px] text-on-surface-variant">{dateLabel(session.start_at)} · {session.subject_label || "تمرکز"}</p></div><span className="shrink-0 text-xs font-extrabold text-primary">{durationLabel(session.duration_seconds)}</span></div>)}</div>}
          </div>
          <div className="rounded-2xl bg-surface-container-low p-4 text-xs leading-6 text-on-surface-variant"><span className="material-symbols-outlined ml-1 align-middle text-primary">cloud_done</span> جلسه تمرکز در PostgreSQL نگهداری می‌شود. در صورت Refresh یا بازگشت به صفحه، سشن فعال از سرور بازیابی خواهد شد.</div>
        </aside>
      </section>
    </div>
  );
}
