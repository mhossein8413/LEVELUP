import { useMemo } from "react";

import {
  useCompleteStreakRescue,
  useGamificationSummary,
  useStartStreakRescue,
  useStreakRescueState,
} from "../hooks/useGamification";

const numberFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
});

function formatNumber(value) {
  return numberFormatter.format(Number(value) || 0);
}

function SectionMessage({ icon, title, description, tone = "neutral" }) {
  const toneStyles = {
    neutral: "border-slate-200 bg-slate-50 text-slate-700",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    warning: "border-amber-200 bg-amber-50 text-amber-800",
    danger: "border-rose-200 bg-rose-50 text-rose-800",
  };

  return (
    <div className={`flex items-start gap-3 rounded-xl border p-4 ${toneStyles[tone]}`}>
      <span className="material-symbols-outlined mt-0.5 text-xl">{icon}</span>
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        <p className="mt-1 text-sm leading-6 opacity-80">{description}</p>
      </div>
    </div>
  );
}

export default function StreakRescueSection() {
  const summaryQuery = useGamificationSummary();
  const rescueQuery = useStreakRescueState();
  const startMutation = useStartStreakRescue();
  const completeMutation = useCompleteStreakRescue();

  const streak = summaryQuery.data?.streak || {};
  const state = rescueQuery.data || {};
  const rescue = state.rescue || null;
  const mission = rescue?.mission || {};
  const autoHabit = mission.auto_created_habit || null;
  const recommendation = useMemo(
    () => state.recommendation || mission.recommendation || null,
    [state.recommendation, mission.recommendation]
  );

  const currentStreak = Number(streak.current_streak) || 0;
  const longestStreak = Number(streak.longest_streak) || 0;
  const isLoading = summaryQuery.isLoading || rescueQuery.isLoading;
  const hasError = summaryQuery.isError || rescueQuery.isError;
  const isAccepted = rescue?.status === "accepted";
  const isWorking = startMutation.isPending || completeMutation.isPending;
  const mode = state.mode;
  const isEligibleOffer =
    (
      (!rescue && (mode === "protect" || mode === "repair") && state.eligible === true) ||
      rescue?.status === "offered"
    ) && Boolean(recommendation);

  const handleStart = () => startMutation.mutate();
  const handleComplete = () => {
    if (rescue?.id) completeMutation.mutate(rescue.id);
  };

  const operationError =
    startMutation.error?.message || completeMutation.error?.message || "";

  const missionTitle =
    autoHabit?.title || recommendation?.habit_title || rescue?.title || "مأموریت استمرار";
  const missionGoal = autoHabit
    ? `${formatNumber(autoHabit.goal_target_value)}${autoHabit.unit ? ` ${autoHabit.unit}` : " نوبت"}`
    : recommendation?.mission_text || "مأموریت کوتاه امروز";

  return (
    <section
      dir="rtl"
      className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <span className="material-symbols-outlined text-2xl">local_fire_department</span>
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-800">نجات زنجیره استمرار</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              ساخت خودکار عادت یک‌روزه و ثبت مأموریت با یک دکمه
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-orange-50 px-3 py-1.5 font-bold text-orange-700">
            {formatNumber(currentStreak)} روز استمرار فعلی
          </span>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-600">
            رکورد: {formatNumber(longestStreak)} روز
          </span>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
            <span className="material-symbols-outlined animate-spin">progress_activity</span>
            در حال بررسی وضعیت استمرار...
          </div>
        )}

        {hasError && !isLoading && (
          <SectionMessage
            icon="error_outline"
            title="دریافت اطلاعات نجات استمرار ناموفق بود"
            description={
              rescueQuery.error?.response?.data?.message ||
              summaryQuery.error?.response?.data?.message ||
              rescueQuery.error?.message ||
              summaryQuery.error?.message ||
              "اطلاعات لازم دریافت نشد."
            }
            tone="warning"
          />
        )}

        {!isLoading && !hasError && mode === "safe" && (
          <SectionMessage
            icon="verified"
            title="استمرار امروزت حفظ شده است"
            description="فعالیت امروز ثبت شده و فعلاً نیازی به مأموریت نجات نداری."
            tone="success"
          />
        )}

        {!isLoading && !hasError && mode === "new" && (
          <SectionMessage
            icon="flag"
            title="زمان ساخت اولین زنجیره استمرار است"
            description="یک فعالیت معتبر ثبت کن تا اولین روز زنجیره‌ات شروع شود."
            tone="neutral"
          />
        )}

        {!isLoading && !hasError && mode === "broken" && !rescue && (
          <SectionMessage
            icon="restart_alt"
            title="در حال حاضر امکان نجات زنجیره قبلی وجود ندارد"
            description={state.message || "می‌توانی از امروز زنجیره جدیدی شروع کنی."}
            tone="danger"
          />
        )}

        {!isLoading && !hasError && isEligibleOffer && (
          <article className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700">
                  <span className="material-symbols-outlined text-sm">auto_awesome</span>
                  پیشنهاد شخصی‌سازی‌شده
                </div>
                <h3 className="mt-3 break-words text-base font-extrabold text-slate-800">
                  {recommendation.habit_title}
                </h3>
                {recommendation.activity_type_name && (
                  <p className="mt-1 text-xs text-slate-500">{recommendation.activity_type_name}</p>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <span className="rounded-xl bg-white px-3 py-2 text-sm font-bold text-indigo-700">
                  امتیاز پیشنهاد: {formatNumber(recommendation.score)}
                </span>
                {recommendation.confidence_label && (
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                    recommendation.confidence === "low"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}>
                    {recommendation.confidence_label}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-white p-3">
              <p className="text-xs font-bold text-slate-500">مأموریت امروز</p>
              <p className="mt-1 text-sm leading-7 text-slate-700">
                {recommendation.mission_text}
              </p>
              {recommendation.reason && (
                <p className="mt-2 text-[11px] leading-5 text-slate-400">
                  {recommendation.reason}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleStart}
              disabled={isWorking}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isWorking ? (
                <span className="material-symbols-outlined animate-spin">progress_activity</span>
              ) : (
                <span className="material-symbols-outlined text-lg">bolt</span>
              )}
              {mode === "protect"
                ? "ساخت خودکار عادت و حفظ استمرار"
                : "ساخت خودکار عادت و نجات زنجیره"}
            </button>
          </article>
        )}

        {!isLoading && !hasError && isAccepted && !autoHabit?.id && (
          <article className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5">
            <p className="text-sm font-bold text-amber-900">آماده‌سازی خودکار عادت کامل نشده است.</p>
            <p className="mt-1 text-xs leading-6 text-amber-800">برای مأموریت‌های قدیمی، عادت یک‌روزه را با همان پیشنهاد قبلی ایجاد کن.</p>
            <button
              type="button"
              onClick={handleStart}
              disabled={isWorking}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-amber-700 disabled:opacity-60"
            >
              ساخت خودکار عادت یک‌روزه
            </button>
          </article>
        )}

        {!isLoading && !hasError && isAccepted && autoHabit?.id && (
          <article className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-emerald-800">
              <span className="material-symbols-outlined text-xl">task_alt</span>
              <h3 className="font-extrabold">عادت یک‌روزه با موفقیت ساخته شد</h3>
            </div>
            <p className="mt-2 text-sm font-bold text-slate-800">{missionTitle}</p>
            {recommendation?.confidence_label && (
              <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                recommendation.confidence === "low"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-800"
              }`}>
                {recommendation.confidence_label}
              </span>
            )}
            <div className="mt-3 grid gap-2 rounded-xl bg-white p-3 text-xs text-slate-600 sm:grid-cols-2">
              <p>هدف امروز: <strong className="text-slate-800">{missionGoal}</strong></p>
              <p>بازه برنامه: <strong className="text-slate-800">{autoHabit?.start_time || "اکنون"} تا ۲۳:۵۹</strong></p>
              <p>تاریخ شروع و پایان: <strong className="text-slate-800">فقط امروز</strong></p>
              <p>وضعیت: <strong className="text-emerald-700">در انتظار تأیید تکمیل</strong></p>
            </div>
            {rescue?.mission?.recommendation?.mission_text && (
              <p className="mt-3 text-xs leading-6 text-slate-600">
                {rescue.mission.recommendation.mission_text}
              </p>
            )}
            <button
              type="button"
              onClick={handleComplete}
              disabled={isWorking || !autoHabit?.id}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {completeMutation.isPending ? (
                <span className="material-symbols-outlined animate-spin">progress_activity</span>
              ) : (
                <span className="material-symbols-outlined">check_circle</span>
              )}
              مأموریت را انجام دادم؛ ثبت خودکار فعالیت و نجات استمرار
            </button>
            <p className="mt-2 text-[11px] leading-5 text-slate-500">
              با زدن این دکمه، فعالیت با مقدار هدف از پیش تعیین‌شده به‌صورت خوداظهاری ثبت می‌شود. فقط پس از انجام واقعی مأموریت آن را تأیید کن.
            </p>
          </article>
        )}

        {!isLoading && !hasError && operationError && (
          <SectionMessage
            icon="error_outline"
            title="عملیات کامل نشد"
            description={operationError}
            tone="warning"
          />
        )}

        {!isLoading && !hasError && completeMutation.isSuccess && (
          <SectionMessage
            icon="verified"
            title="مأموریت با موفقیت ثبت شد"
            description={
              Number(completeMutation.data?.rescue?.reward_xp || 0) > 0
                ? `زنجیره استمرار احیا شد و ${formatNumber(completeMutation.data.rescue.reward_xp)} XP پاداش گرفتی.`
                : `فعالیت امروز ثبت شد و استمرار حفظ شد. تعداد روزهای فعلی: ${formatNumber(completeMutation.data?.rescue?.streak?.current_streak || summaryQuery.data?.streak?.current_streak || 0)} روز.`
            }
            tone="success"
          />
        )}

        {!isLoading && !hasError && mode === "protect" && !rescue && !state.eligible && (
          <SectionMessage
            icon="info"
            title="پیشنهاد خودکار در دسترس نیست"
            description={state.message || "برای امروز پیشنهاد مناسبی پیدا نشد."}
            tone="neutral"
          />
        )}

        {!isLoading && !hasError && mode === "repair" && !rescue && !state.eligible && (
          <SectionMessage
            icon="info"
            title="نجات هوشمند فعلاً در دسترس نیست"
            description={state.message || "شرایط لازم برای استفاده از نجات زنجیره فراهم نیست."}
            tone="neutral"
          />
        )}

        {(startMutation.isPending || completeMutation.isPending) && (
          <p className="text-center text-xs text-slate-500">
            لطفاً صفحه را نبند؛ عملیات در حال ثبت اتمیک در حساب تو است.
          </p>
        )}
      </div>
    </section>
  );
}
