import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import achievementService from "../../../services/achievementService";

const CATEGORIES = [
  ["all", "همه"], ["streak", "استمرار"], ["focus", "تمرکز و یادگیری"], ["social", "اجتماعی"], ["legendary", "افسانه‌ای"],
];
const STATUSES = [["all", "همه وضعیت‌ها"], ["unlocked", "بازشده"], ["locked", "قفل‌شده"]];
const tierColors = {
  bronze: "bg-amber-50 text-amber-800 border-amber-200",
  silver: "bg-slate-100 text-slate-700 border-slate-200",
  gold: "bg-yellow-50 text-yellow-800 border-yellow-200",
  legendary: "bg-violet-50 text-violet-800 border-violet-200",
};

function n(value) { return Number(value || 0).toLocaleString("fa-IR"); }

export default function AchievementBadgesSection() {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState([]);
  const query = useQuery({
    queryKey: ["gamification", "achievements", category, status],
    queryFn: () => achievementService.getAchievements({ category, status }),
    staleTime: 20_000,
  });
  const recentQuery = useQuery({
    queryKey: ["gamification", "achievements", "recent"],
    queryFn: () => achievementService.getRecent({ limit: 3 }),
    staleTime: 30_000,
  });
  const badges = query.data?.badges || [];
  const recentBadges = recentQuery.data?.badges || [];
  const unlocked = useMemo(() => badges.filter((badge) => badge.is_unlocked), [badges]);

  useEffect(() => {
    if (query.data) {
      const currentFeatured = (query.data.featured || []).map((badge) => badge.badge_id || badge.id).filter(Boolean);
      setSelected(currentFeatured);
    }
  }, [query.data]);

  const featureMutation = useMutation({
    mutationFn: () => achievementService.setFeatured(selected),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gamification", "achievements"] }),
  });

  const toggleFeatured = (badgeId) => {
    setSelected((previous) => previous.includes(badgeId)
      ? previous.filter((id) => id !== badgeId)
      : previous.length < 3 ? [...previous, badgeId] : previous);
  };

  return (
    <section className="space-y-4" dir="rtl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-lg font-extrabold text-on-surface">نشان‌ها و دستاوردها</h2><p className="mt-1 text-xs leading-6 text-on-surface-variant">پیشرفت معیارهای واقعی و نشان‌های قابل‌نمایش در پروفایل.</p></div>
        <button type="button" onClick={() => query.refetch()} disabled={query.isFetching} className="rounded-xl bg-surface-container px-3 py-2 text-xs font-bold text-on-surface-variant">به‌روزرسانی</button>
      </div>

      {query.data?.summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[["کل نشان‌ها", query.data.summary.total_badges], ["بازشده", query.data.summary.unlocked_badges], ["قفل‌شده", query.data.summary.locked_badges], ["تکمیل", `${n(query.data.summary.completion_percent)}٪`]].map(([label, value]) => <div key={label} className="rounded-xl bg-white p-3 shadow-sm"><p className="text-[10px] text-on-surface-variant">{label}</p><p className="mt-1 text-lg font-extrabold text-on-surface">{typeof value === "string" ? value : n(value)}</p></div>)}
        </div>
      )}

      {recentBadges.length > 0 && (
        <section className="rounded-2xl bg-primary-fixed/30 p-4">
          <div className="flex items-center justify-between gap-2"><div><h3 className="text-xs font-extrabold text-primary">آخرین نشان‌های دریافت‌شده</h3><p className="mt-1 text-[10px] text-on-surface-variant">سه دستاورد اخیر شما</p></div><span className="material-symbols-outlined text-xl text-primary">workspace_premium</span></div>
          <div className="mt-3 flex flex-wrap gap-2">
            {recentBadges.map((badge) => <div key={badge.badge_id || badge.id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2"><span className="material-symbols-outlined text-lg text-primary">{badge.icon || "military_tech"}</span><span className="text-[10px] font-bold text-on-surface">{badge.title || badge.name}</span><span className="text-[9px] text-outline">{badge.unlocked_at_label || "دریافت‌شده"}</span></div>)}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map(([value, label]) => <button key={value} type="button" onClick={() => setCategory(value)} className={`rounded-full px-3 py-2 text-xs font-bold ${category === value ? "bg-primary text-white" : "bg-white text-on-surface-variant"}`}>{label}</button>)}
        <select value={status} onChange={(event) => setStatus(event.target.value)} className="mr-auto rounded-xl bg-white px-3 py-2 text-xs font-semibold text-on-surface-variant outline-none">{STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </div>

      {query.isLoading ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-on-surface-variant">در حال دریافت نشان‌ها...</div> : null}
      {query.isError ? <div className="rounded-2xl bg-error-container/40 p-5 text-xs text-on-error-container">{query.error?.response?.data?.message || "دریافت نشان‌ها ناموفق بود."}<button onClick={() => query.refetch()} className="mr-2 font-bold underline">تلاش دوباره</button></div> : null}
      {!query.isLoading && !query.isError && badges.length === 0 ? <div className="rounded-2xl border border-dashed border-outline-variant bg-white p-8 text-center text-sm text-on-surface-variant">نشانی با فیلتر انتخاب‌شده وجود ندارد.</div> : null}

      {badges.length > 0 && <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {badges.map((badge) => {
          const selectedValue = selected.includes(badge.badge_id);
          const isFeatured = selectedValue || badge.is_featured;
          return (
            <article key={badge.badge_id} className={`rounded-2xl border bg-white p-4 shadow-sm ${badge.is_unlocked ? "border-secondary/30" : "border-outline-variant/30"}`}>
              <div className="flex items-start gap-3">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${badge.is_unlocked ? "bg-primary-fixed text-primary" : "bg-surface-container text-outline"}`}><span className="material-symbols-outlined text-2xl">{badge.icon || "military_tech"}</span></div>
                <div className="min-w-0 flex-1"><h3 className="text-sm font-extrabold text-on-surface">{badge.title || badge.name}</h3><p className="mt-1 text-[11px] leading-5 text-on-surface-variant">{badge.description}</p></div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2"><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${tierColors[badge.tier] || "bg-surface-container text-on-surface-variant border-outline-variant"}`}>{badge.tier_label || badge.tier}</span><span className="rounded-full bg-surface-container px-2.5 py-1 text-[10px] text-on-surface-variant">{badge.category_label}</span><span className="mr-auto text-[11px] font-bold text-primary">{n(badge.xp_reward)} XP</span></div>
              <div className="mt-4 flex items-center justify-between text-[10px]"><span className="font-semibold text-on-surface-variant">پیشرفت</span><span className="font-bold text-primary">{n(badge.progress_value)} از {n(badge.criteria_target)} · {n(badge.progress_percent)}٪</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container-high"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, Number(badge.progress_percent || 0)))}%` }} /></div>
              <div className="mt-3 flex items-center justify-between gap-2"><span className={`text-[10px] font-bold ${badge.is_unlocked ? "text-secondary" : "text-outline"}`}>{badge.is_unlocked ? `دریافت‌شده ${badge.unlocked_at_label || ""}` : `${n(badge.remaining_value)} تا دریافت`}</span>
                {badge.is_unlocked && <button type="button" onClick={() => toggleFeatured(badge.badge_id)} className={`rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${isFeatured ? "bg-primary text-white" : "bg-primary-fixed text-primary"}`}>{isFeatured ? "نشان منتخب" : "انتخاب برای پروفایل"}</button>}
              </div>
            </article>
          );
        })}
      </div>}

      {unlocked.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-primary-fixed/40 p-4"><div><p className="text-xs font-bold text-primary">نشان‌های منتخب پروفایل</p><p className="mt-1 text-[11px] text-on-surface-variant">حداکثر ۳ نشان بازشده را برای نمایش در پروفایل انتخاب کن.</p></div><button type="button" onClick={() => featureMutation.mutate()} disabled={featureMutation.isPending || selected.length > 3} className="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{featureMutation.isPending ? "در حال ذخیره..." : "ذخیره انتخاب‌ها"}</button></div>}
      {featureMutation.isError && <p className="rounded-xl bg-error-container/40 p-3 text-xs text-on-error-container">{featureMutation.error?.response?.data?.message || "ذخیره نشان‌های منتخب ناموفق بود."}</p>}
      {featureMutation.isSuccess && <p className="text-xs font-semibold text-secondary">نشان‌های منتخب ذخیره شدند.</p>}
    </section>
  );
}
