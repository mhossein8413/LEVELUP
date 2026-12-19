import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useWeeklyMatrix } from "../../goals/hooks/useGoalsData";
import { useGamificationSummary } from "../hooks/useGamification";

const numberFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
});

function formatNumber(value) {
  return numberFormatter.format(Number(value) || 0);
}

function getDateGap(fromDate, toDate) {
  if (!fromDate || !toDate) return null;

  const from = new Date(`${fromDate}T12:00:00Z`);
  const to = new Date(`${toDate}T12:00:00Z`);

  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime())
  ) {
    return null;
  }

  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

function getRemainingText(habit, day) {
  if (habit.tracking_mode === "boolean") {
    return "یک نوبت از این عادت را انجام بده و ثبت کن.";
  }

  const target = Number(day.target_value);
  const current = Number(day.current_value);

  if (
    !Number.isFinite(target) ||
    !Number.isFinite(current) ||
    target <= 0
  ) {
    return "پیشرفت این عادت را در صفحه اهداف بررسی کن.";
  }

  const remaining = Math.max(0, target - current);
  const unit = day.unit || habit.default_unit || "واحد";

  if (habit.tracking_mode === "duration") {
    return `حدود ${formatNumber(remaining)} ${unit} دیگر فعالیت ثبت کن تا به هدف روزانه برسی.`;
  }

  return `${formatNumber(remaining)} ${unit} دیگر از این فعالیت انجام بده تا هدف امروز کامل شود.`;
}

function buildCandidates(matrix) {
  const today = matrix?.week?.today;
  const habits = matrix?.habits || [];

  if (!today || !Array.isArray(habits)) return [];

  return habits
    .map((habit) => {
      const day = (habit.days || []).find(
        (item) => item.date === today
      );

      if (!day || !day.scheduled || day.status === "completed") {
        return null;
      }

      if (
        habit.goal_direction !== "increase" &&
        habit.goal_direction !== "maintain"
      ) {
        return null;
      }

      if (
        habit.tracking_mode !== "boolean" &&
        (day.target_value == null || day.progress_percent == null)
      ) {
        return null;
      }

      if (day.is_target_reached === true) return null;

      const progress = Math.max(
        0,
        Math.min(100, Number(day.progress_percent) || 0)
      );

      // The first suggestion is the eligible daily goal closest to completion.
      // A small tie-breaker prioritizes a habit already marked in progress.
      const score =
        progress + (day.status === "in_progress" ? 0.5 : 0);

      return {
        habitId: habit.id,
        title: habit.title,
        activityTypeName: habit.activity_type_name,
        trackingMode: habit.tracking_mode,
        progress,
        day,
        description: getRemainingText(habit, day),
        score,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);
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
  const navigate = useNavigate();
  const [selectedIndex, setSelectedIndex] = useState(0);

  const streakQuery = useGamificationSummary();
  const matrixQuery = useWeeklyMatrix();

  const streak = streakQuery.data?.streak || {};
  const matrix = matrixQuery.data;
  const today = matrix?.week?.today;

  const candidates = useMemo(
    () => buildCandidates(matrix),
    [matrix]
  );

  const currentStreak = Number(streak.current_streak) || 0;
  const longestStreak = Number(streak.longest_streak) || 0;
  const lastActivityDate = streak.last_activity_date || null;
  const dateGap = getDateGap(lastActivityDate, today);

  const streakState = useMemo(() => {
    if (lastActivityDate && dateGap === 0) return "safe";
    if (currentStreak > 0) return "at-risk";
    if (longestStreak > 0) return "broken";
    return "new";
  }, [currentStreak, dateGap, lastActivityDate, longestStreak]);

  const selectedCandidate = candidates.length
    ? candidates[selectedIndex % candidates.length]
    : null;

  const isLoading = streakQuery.isLoading || matrixQuery.isLoading;
  const hasError = streakQuery.isError || matrixQuery.isError;

  const handleOpenGoals = () => {
    navigate("/goals", {
      state: selectedCandidate
        ? {
            streakRescueSuggestion: {
              habitId: selectedCandidate.habitId,
              habitTitle: selectedCandidate.title,
              date: today,
            },
          }
        : undefined,
    });
  };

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
            <h2 className="text-lg font-extrabold text-slate-800">
              نجات زنجیره استمرار
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              پیشنهاد فعالیت بر اساس میزان پیشرفت عادت‌های امروز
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
            در حال بررسی وضعیت استمرار و اهداف امروز...
          </div>
        )}

        {hasError && !isLoading && (
          <SectionMessage
            icon="error_outline"
            title="دریافت اطلاعات نجات استمرار ناموفق بود"
            description={
              matrixQuery.error?.response?.data?.message ||
              streakQuery.error?.response?.data?.message ||
              matrixQuery.error?.message ||
              streakQuery.error?.message ||
              "اطلاعات لازم برای پیشنهاد فعالیت دریافت نشد."
            }
            tone="warning"
          />
        )}

        {!isLoading && !hasError && streakState === "safe" && (
          <SectionMessage
            icon="verified"
            title="استمرار امروزت ثبت شده است"
            description="امروز حداقل یک هدف روزانه را تکمیل کرده‌ای و زنجیره فعلی‌ات برای امروز حفظ شده است."
            tone="success"
          />
        )}

        {!isLoading && !hasError && streakState === "at-risk" && (
          <SectionMessage
            icon="schedule"
            title="برای حفظ استریکت هنوز فرصت داری"
            description="آخرین روز ثبت‌شده امروز نیست. یکی از هدف‌های روزانه باقی‌مانده را کامل کن تا استمرار امروزت ثبت شود."
            tone="warning"
          />
        )}

        {!isLoading && !hasError && streakState === "broken" && (
          <SectionMessage
            icon="restart_alt"
            title="زنجیره قبلی قطع شده است"
            description="می‌توانی با انجام یک هدف روزانه دوباره شروع کنی. احیای زنجیره قبلی و پاداش نجات، تا زمان اتصال سرویس بک‌اند از این صفحه انجام نمی‌شود."
            tone="danger"
          />
        )}

        {!isLoading && !hasError && streakState === "new" && (
          <SectionMessage
            icon="flag"
            title="زمان ساخت اولین زنجیره استمرار است"
            description="یک هدف روزانه را انتخاب کن و تکمیل آن را ثبت کن تا زنجیره‌ات شروع شود."
            tone="neutral"
          />
        )}

        {!isLoading && !hasError && selectedCandidate && streakState !== "safe" && (
          <article className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700">
                  <span className="material-symbols-outlined text-sm">auto_awesome</span>
                  پیشنهاد الگوریتم
                </div>
                <h3 className="mt-3 break-words text-base font-extrabold text-slate-800">
                  {selectedCandidate.title}
                </h3>
                {selectedCandidate.activityTypeName && (
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedCandidate.activityTypeName}
                  </p>
                )}
              </div>
              <span className="shrink-0 rounded-xl bg-white px-3 py-2 text-sm font-bold text-indigo-700">
                {formatNumber(selectedCandidate.progress)}٪ تکمیل
              </span>
            </div>

            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${selectedCandidate.progress}%` }}
              />
            </div>

            <div className="mt-4 rounded-xl bg-white p-3">
              <p className="text-xs font-bold text-slate-500">قدم پیشنهادی</p>
              <p className="mt-1 text-sm leading-7 text-slate-700">
                {selectedCandidate.description}
              </p>
              <p className="mt-2 text-[11px] leading-5 text-slate-400">
                این پیشنهاد از بین هدف‌های روزانه برنامه‌ریزی‌شده، با اولویت عادت نزدیک‌تر به تکمیل انتخاب شده است.
              </p>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={handleOpenGoals}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-indigo-700"
              >
                <span className="material-symbols-outlined text-lg">task_alt</span>
                رفتن به ثبت این عادت
              </button>

              {candidates.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIndex((current) =>
                      (current + 1) % candidates.length
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
                >
                  <span className="material-symbols-outlined text-lg">autorenew</span>
                  پیشنهاد دیگر
                </button>
              )}
            </div>
          </article>
        )}

        {!isLoading && !hasError && !selectedCandidate && streakState !== "safe" && (
          <SectionMessage
            icon="event_available"
            title="پیشنهاد خودکار در دسترس نیست"
            description="در ماتریس امروز، هدف روزانه واجد شرایط و تکمیل‌نشده‌ای پیدا نشد. عادت‌ها و برنامه روزانه‌ات را در صفحه اهداف بررسی کن."
            tone="neutral"
          />
        )}

        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-3">
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined mt-0.5 text-base text-slate-400">info</span>
            <p className="text-xs leading-6 text-slate-500">
              در این مرحله، الگوریتم پیشنهاد را از داده واقعی ماتریس هفتگی می‌سازد و دکمه، صفحه عادت‌ها را باز می‌کند. ثبت رسمی نجات استریک، بازیابی زنجیره قطع‌شده و پاداش ۱۵ XP هنوز به API اختصاصی بک‌اند نیاز دارند؛ این صفحه به‌تنهایی چیزی را به‌عنوان نجات موفق ثبت نمی‌کند.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
