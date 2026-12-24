import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import challengeService from "../../services/challengeService";
import RealtimeChatPanel from "../../components/chat/RealtimeChatPanel";

function number(value) { return Number(value || 0).toLocaleString("fa-IR"); }
function date(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}
const difficultyLabels = { easy: "آسان", medium: "متوسط", advanced: "پیشرفته", challenging: "چالش‌برانگیز" };
const statusLabels = { draft: "پیش‌نویس", open: "در انتظار شروع", active: "در حال اجرا", completed: "تکمیل‌شده", cancelled: "لغوشده" };

export default function ChallengeDetailsPage() {
  const { challengeId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("overview");
  const detailQuery = useQuery({
    queryKey: ["challenges", "detail", challengeId],
    queryFn: async () => {
      const response = await challengeService.getDetail(challengeId);
      if (!response?.success || !response?.challenge) throw new Error(response?.message || "دریافت جزئیات چالش ناموفق بود.");
      return response.challenge;
    },
    enabled: Boolean(challengeId),
  });
  const leaderboardQuery = useQuery({
    queryKey: ["challenges", "leaderboard", challengeId],
    queryFn: () => challengeService.getLeaderboard(challengeId, { page: 1, page_size: 50 }),
    enabled: Boolean(challengeId) && activeTab === "leaderboard",
  });
  const joinMutation = useMutation({
    mutationFn: () => challengeService.join(challengeId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["challenges", "detail", challengeId] }),
        queryClient.invalidateQueries({ queryKey: ["challenges", "mine"] }),
        queryClient.invalidateQueries({ queryKey: ["challenges", "explore"] }),
      ]);
    },
  });
  const leaveMutation = useMutation({
    mutationFn: () => challengeService.leave(challengeId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["challenges", "detail", challengeId] }),
        queryClient.invalidateQueries({ queryKey: ["challenges", "mine"] }),
      ]);
    },
  });

  const challenge = detailQuery.data;
  const progress = Math.max(0, Math.min(100, Number(challenge?.progress_percent || 0)));
  const participantActive = challenge?.participant_status === "active";
  const leaderboard = leaderboardQuery.data?.leaderboard || [];
  const actionError = joinMutation.error || leaveMutation.error;

  if (detailQuery.isLoading) return <div dir="rtl" className="rounded-2xl bg-white p-10 text-center text-sm text-on-surface-variant">در حال دریافت جزئیات چالش...</div>;
  if (detailQuery.isError) return <div dir="rtl" className="rounded-2xl bg-error-container/40 p-6 text-sm text-on-error-container">{detailQuery.error?.response?.data?.message || detailQuery.error?.message || "دسترسی به چالش ممکن نیست."}<div className="mt-4 flex gap-2"><button onClick={() => detailQuery.refetch()} className="font-bold underline">تلاش دوباره</button><button onClick={() => navigate(-1)} className="font-bold underline">بازگشت</button></div></div>;

  return (
    <div dir="rtl" className="space-y-6">
      <div className="flex items-center justify-between gap-3"><Link to="/challenges" className="text-xs font-bold text-primary">← بازگشت به چالش‌های من</Link><span className="rounded-full bg-surface-container px-3 py-1 text-[11px] font-semibold text-on-surface-variant">{statusLabels[challenge.status] || challenge.status}</span></div>
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-primary to-primary-container p-6 text-white shadow-lg sm:p-8">
        <p className="text-xs font-semibold text-primary-fixed">{challenge.category?.name || "چالش LEVEL UP"}</p>
        <h1 className="mt-3 text-2xl font-extrabold leading-9 sm:text-3xl">{challenge.title}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-white/85">{challenge.description || "برای این چالش توضیحی ثبت نشده است."}</p>
        <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-lg bg-white/15 px-3 py-2">{difficultyLabels[challenge.difficulty_level] || "—"}</span>
          <span className="rounded-lg bg-white/15 px-3 py-2">{number(challenge.participants_count)} شرکت‌کننده</span>
          <span className="rounded-lg bg-white/15 px-3 py-2">{number(challenge.reward_xp)} XP</span>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {challenge.can_join && <button type="button" onClick={() => joinMutation.mutate()} disabled={joinMutation.isPending} className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-primary disabled:opacity-50">{joinMutation.isPending ? "در حال عضویت..." : "پیوستن به چالش"}</button>}
          {challenge.can_leave && <button type="button" onClick={() => { if (window.confirm("از این چالش خارج می‌شوی؟")) leaveMutation.mutate(); }} disabled={leaveMutation.isPending} className="rounded-xl bg-white/15 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">خروج از چالش</button>}
          {participantActive && <button type="button" onClick={() => setActiveTab("chat")} className="rounded-xl bg-secondary-container px-5 py-3 text-sm font-bold text-on-secondary-container">گفت‌وگوی چالش</button>}
        </div>
      </section>

      {actionError && <p className="rounded-xl bg-error-container/40 p-3 text-xs text-on-error-container">{actionError?.response?.data?.message || "عملیات انجام نشد."}</p>}
      <nav className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 shadow-sm">
        {[ ["overview", "نمای کلی", "info"], ["leaderboard", "رتبه‌بندی", "leaderboard"], ["chat", "گفت‌وگو", "forum"] ].map(([id, label, icon]) => (
          <button key={id} type="button" onClick={() => setActiveTab(id)} disabled={id === "chat" && !participantActive} title={id === "chat" && !participantActive ? "برای گفت‌وگو باید عضو فعال چالش باشی." : undefined} className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-bold ${activeTab === id ? "bg-primary text-white" : "bg-surface-container-low text-on-surface-variant disabled:opacity-40"}`}><span className="material-symbols-outlined text-lg">{icon}</span>{label}</button>
        ))}
      </nav>

      {activeTab === "overview" && (
        <div className="space-y-5">
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[["روز جاری", challenge.current_day ? `${number(challenge.current_day)} از ${number(challenge.duration_days)}` : "شروع نشده", "calendar_today"], ["روزهای تکمیل‌شده", number(challenge.completed_days), "task_alt"], ["فعالیت‌های ثبت‌شده", number(challenge.activity_count), "check_circle"], ["روزهای باقی‌مانده", number(challenge.remaining_days), "hourglass_bottom"]].map(([label, value, icon]) => <div key={label} className="rounded-2xl bg-white p-4 shadow-sm"><span className="material-symbols-outlined text-xl text-primary">{icon}</span><p className="mt-2 text-xs text-on-surface-variant">{label}</p><p className="mt-1 text-lg font-extrabold text-on-surface">{value}</p></div>)}
          </section>
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-extrabold text-on-surface">پیشرفت من</h2><strong className="text-sm text-primary">{challenge.progress_percent == null ? "—" : `${number(progress)}٪`}</strong></div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-surface-container-high"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="mt-3 text-xs leading-6 text-on-surface-variant">{challenge.today_status_label || "هنوز اطلاعات فعالیتی برای این چالش ثبت نشده است."}</p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs"><div><span className="text-outline">شروع</span><p className="mt-1 font-semibold">{date(challenge.start_at)}</p></div><div><span className="text-outline">پایان</span><p className="mt-1 font-semibold">{date(challenge.end_at)}</p></div><div><span className="text-outline">مهلت عضویت</span><p className="mt-1 font-semibold">{date(challenge.join_deadline)}</p></div></div>
          </section>
        </div>
      )}

      {activeTab === "leaderboard" && (
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-base font-extrabold">رتبه‌بندی چالش</h2><p className="mt-1 text-xs text-on-surface-variant">رتبه بر اساس روزهای تکمیل‌شده و سپس تعداد فعالیت تعیین می‌شود.</p></div><div className="rounded-xl bg-primary-fixed px-3 py-2 text-xs font-bold text-primary">رتبه من: {leaderboardQuery.data?.my_rank ? number(leaderboardQuery.data.my_rank) : "—"}</div></div>
          {leaderboardQuery.isLoading ? <p className="py-8 text-center text-sm text-on-surface-variant">در حال دریافت رتبه‌بندی...</p> : leaderboardQuery.isError ? <p className="py-6 text-center text-xs text-error">{leaderboardQuery.error?.response?.data?.message || "دریافت رتبه‌بندی ناموفق بود."}</p> : leaderboard.length === 0 ? <p className="py-8 text-center text-sm text-on-surface-variant">هنوز رتبه‌ای برای نمایش وجود ندارد.</p> : (
            <div className="divide-y divide-outline-variant/20">{leaderboard.map((row) => <div key={row.user.id} className={`flex items-center gap-3 py-3 ${row.is_me ? "rounded-xl bg-primary-fixed/30 px-3" : ""}`}><span className="w-8 text-center text-sm font-extrabold text-primary">{number(row.rank)}</span><div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-surface-container text-sm font-bold">{row.user.avatar_url ? <img src={row.user.avatar_url} alt="" className="h-full w-full object-cover" /> : (row.user.display_name || "?").slice(0, 1)}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{row.user.display_name || "کاربر"}{row.is_me ? " (شما)" : ""}</p><p className="mt-1 text-[10px] text-on-surface-variant">{number(row.completed_days)} روز · {number(row.activity_count)} فعالیت</p></div><span className="text-sm font-extrabold text-on-surface">{number(row.score)}</span></div>)}</div>
          )}
        </section>
      )}

      {activeTab === "chat" && participantActive && <RealtimeChatPanel roomType="challenge" roomId={challengeId} title={`گفت‌وگوی ${challenge.title}`} embedded />}
    </div>
  );
}
