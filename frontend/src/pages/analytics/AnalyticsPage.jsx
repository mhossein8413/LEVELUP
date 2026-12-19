import { useDashboard } from "../../features/dashboard/hooks/useDashboard";
import { useGamificationSummary } from "../../features/gamification/hooks/useGamification";

import WeeklyActivity from "../../features/dashboard/components/WeeklyActivity";
import HabitCalendarSections from "../../features/goals/components/HabitCalendarSections";
import Alert from "../../components/ui/Alert";

const numberFormatter = new Intl.NumberFormat("fa-IR");

function formatNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? numberFormatter.format(number) : "—";
}

function formatDuration(seconds = 0) {
  const totalMinutes = Math.floor((Number(seconds) || 0) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return `${formatNumber(hours)} ساعت و ${formatNumber(minutes)} دقیقه`;
  }

  return `${formatNumber(minutes)} دقیقه`;
}

function MetricCard({ title, value, description, icon, tone = "primary" }) {
  const tones = {
    primary: "bg-primary-fixed text-primary",
    secondary: "bg-secondary-container text-on-secondary-container",
    tertiary: "bg-tertiary-fixed text-on-tertiary-fixed",
    neutral: "bg-surface-container text-on-surface",
  };

  return (
    <article className="flex min-w-0 flex-col justify-between rounded-2xl border border-outline-variant/20 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-on-surface-variant">{title}</p>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
          <span className="material-symbols-outlined text-xl">{icon}</span>
        </div>
      </div>
      <div className="mt-5">
        <p className="break-words text-2xl font-black text-on-surface">{value}</p>
        <p className="mt-2 text-xs leading-5 text-on-surface-variant">{description}</p>
      </div>
    </article>
  );
}

function getHabitGoal(habit) {
  const goals = habit?.goals || {};
  return goals.daily || goals.weekly || goals.monthly || null;
}

function getGoalPeriodLabel(goal) {
  if (goal?.period_type === "daily") return "هدف روزانه";
  if (goal?.period_type === "weekly") return "هدف هفتگی";
  if (goal?.period_type === "monthly") return "هدف ماهانه";
  return "هدف ثبت‌شده";
}

function HabitProgressCard({ habit }) {
  const goal = getHabitGoal(habit);
  const hasPercent = Number.isFinite(Number(goal?.progress_percent));
  const percent = hasPercent
    ? Math.max(0, Math.min(100, Number(goal.progress_percent)))
    : null;

  const current = goal?.current_value;
  const target = goal?.target_value;
  const unit = goal?.unit ? ` ${goal.unit}` : "";

  let progressText = "برای این عادت هدف فعالی ثبت نشده است.";

  if (goal) {
    if (habit.tracking_mode === "boolean") {
      progressText = goal.is_target_reached
        ? "هدف این بازه تکمیل شده است."
        : `${formatNumber(current)} از ${formatNumber(target)} نوبت`;
    } else {
      progressText = `${formatNumber(current)} از ${formatNumber(target)}${unit}`;
    }
  }

  return (
    <article className="rounded-xl border border-outline-variant/30 bg-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-bold text-on-surface">{habit.title}</h3>
          <p className="mt-1 text-xs text-on-surface-variant">
            {goal ? getGoalPeriodLabel(goal) : "بدون هدف فعال"}
          </p>
        </div>

        <span className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${
          goal?.is_target_reached === true
            ? "bg-secondary-container text-on-secondary-container"
            : "bg-surface-container text-on-surface-variant"
        }`}>
          {goal?.is_target_reached === true ? "تکمیل‌شده" : "در حال پیگیری"}
        </span>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3 text-xs text-on-surface-variant">
          <span>{progressText}</span>
          {percent !== null && <span className="font-bold">{formatNumber(percent)}٪</span>}
        </div>

        {percent !== null && (
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
        )}
      </div>
    </article>
  );
}

function QueryError({ title, error, onRetry }) {
  return (
    <div className="rounded-2xl border border-error/20 bg-white p-4">
      <Alert type="error">
        {error?.response?.data?.message || error?.message || title}
      </Alert>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white transition hover:bg-primary-container"
      >
        تلاش مجدد
      </button>
    </div>
  );
}

export default function AnalyticsPage() {
  const dashboardQuery = useDashboard();
  const gamificationQuery = useGamificationSummary();

  const dashboard = dashboardQuery.data || {};
  const summary = dashboard.summary || {};
  const gamification = gamificationQuery.data || {};
  const streak = gamification.streak || {};
  const level = gamification.level || {};
  const weeklyActivity = Array.isArray(dashboard.weekly_activity)
    ? dashboard.weekly_activity
    : [];
  const habits = Array.isArray(dashboard.habits) ? dashboard.habits : [];

  const isInitialLoading =
    (dashboardQuery.isLoading || gamificationQuery.isLoading) &&
    !dashboardQuery.data &&
    !gamificationQuery.data;

  if (isInitialLoading) {
    return (
      <div dir="rtl" className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <span className="material-symbols-outlined animate-spin text-4xl text-primary">
          progress_activity
        </span>
        <p className="text-sm text-on-surface-variant">
          در حال دریافت آمار و اطلاعات پیشرفت...
        </p>
      </div>
    );
  }

  const dailyGoalsReached = Number(summary.daily_goals_reached) || 0;
  const dailyGoalsCount = Number(summary.daily_goals_count) || 0;

  return (
    <div dir="rtl" className="mx-auto w-full max-w-7xl space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2 text-primary">
          <span className="material-symbols-outlined">insights</span>
          <span className="text-xs font-semibold">گزارش عملکرد</span>
        </div>
        <h1 className="text-2xl font-extrabold text-on-surface sm:text-3xl">
          آمار و پیشرفت
        </h1>
        <p className="text-sm leading-7 text-on-surface-variant">
          وضعیت امروز، فعالیت‌های هفته جاری، میزان پیشرفت عادت‌ها و استمرار خود را بررسی کن.
        </p>
        <p className="text-xs text-outline">
          داده‌های این صفحه بر اساس بازه امروز و هفته جاری محاسبه شده‌اند.
        </p>
      </header>

      {dashboardQuery.isError && (
        <QueryError
          title="دریافت آمار فعالیت‌ها ناموفق بود."
          error={dashboardQuery.error}
          onRetry={() => dashboardQuery.refetch()}
        />
      )}

      {gamificationQuery.isError && (
        <QueryError
          title="دریافت XP و استمرار ناموفق بود."
          error={gamificationQuery.error}
          onRetry={() => gamificationQuery.refetch()}
        />
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          title="مجموع XP"
          value={`${formatNumber(gamification.total_xp)} XP`}
          description="مجموع امتیازهای اعطاشده به حساب شما"
          icon="bolt"
          tone="primary"
        />
        <MetricCard
          title="سطح فعلی"
          value={level.level != null ? formatNumber(level.level) : "—"}
          description={level.xp_remaining_to_next_level != null
            ? `${formatNumber(level.xp_remaining_to_next_level)} XP تا سطح بعدی`
            : "بر اساس مجموع امتیاز تجربه"}
          icon="trending_up"
          tone="tertiary"
        />
        <MetricCard
          title="استمرار فعلی"
          value={`${formatNumber(streak.current_streak)} روز`}
          description={`بهترین رکورد: ${formatNumber(streak.longest_streak)} روز`}
          icon="local_fire_department"
          tone="secondary"
        />
        <MetricCard
          title="عادت‌های فعال امروز"
          value={formatNumber(summary.active_habits_count)}
          description="عادت‌های فعال و برنامه‌ریزی‌شده برای امروز"
          icon="track_changes"
          tone="neutral"
        />
        <MetricCard
          title="اهداف روزانه تکمیل‌شده"
          value={dailyGoalsCount > 0
            ? `${formatNumber(dailyGoalsReached)} از ${formatNumber(dailyGoalsCount)}`
            : formatNumber(dailyGoalsReached)}
          description={dailyGoalsCount > 0
            ? "تعداد اهداف تکمیل‌شده از مجموع اهداف روزانه"
            : "برای امروز هدف روزانه‌ای در داشبورد موجود نیست."}
          icon="task_alt"
          tone="secondary"
        />
        <MetricCard
          title="فعالیت‌های ثبت‌شده امروز"
          value={formatNumber(summary.completed_activities_today)}
          description={`زمان فعالیت امروز: ${formatDuration(summary.total_duration_seconds_today)}`}
          icon="schedule"
          tone="primary"
        />
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-5">
          <WeeklyActivity days={weeklyActivity} />
        </div>

        <div className="min-w-0 rounded-2xl border border-outline-variant/20 bg-white p-5 shadow-sm xl:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <span className="material-symbols-outlined text-2xl text-primary">
              checklist
            </span>
            <div>
              <h2 className="font-bold text-on-surface">پیشرفت عادت‌ها</h2>
              <p className="mt-1 text-xs text-on-surface-variant">
                بر اساس هدف فعال هر عادت در اولویت روزانه، هفتگی یا ماهانه
              </p>
            </div>
          </div>

          {habits.length > 0 ? (
            <div className="space-y-3">
              {habits.map((habit) => (
                <HabitProgressCard key={habit.id} habit={habit} />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center">
              <span className="material-symbols-outlined text-3xl text-outline">event_busy</span>
              <p className="mt-2 text-sm font-semibold text-on-surface">
                عادت برنامه‌ریزی‌شده‌ای برای امروز وجود ندارد.
              </p>
              <p className="mt-1 text-xs leading-6 text-on-surface-variant">
                عادت‌های فعال و زمان‌بندی‌شده در این بخش نمایش داده می‌شوند.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-extrabold text-on-surface">
            تقویم پیشرفت
          </h2>
          <p className="mt-1 text-xs leading-6 text-on-surface-variant">
            نمای هفتگی و تقویم ماهانه عملکرد عادت‌ها
          </p>
        </div>
        <HabitCalendarSections variant="dashboard" />
      </section>

      <div className="flex items-start gap-3 rounded-xl bg-surface-container-low p-4">
        <span className="material-symbols-outlined mt-0.5 shrink-0 text-xl text-secondary">
          info
        </span>
        <p className="text-xs leading-7 text-on-surface-variant">
          آمار فعالیت‌ها از API داشبورد و اطلاعات XP و استمرار از API گیمیفیکیشن دریافت می‌شوند. در نسخه فعلی، گزارش بازه‌های سفارشی، نرخ پایبندی ۳۰روزه و آمار چالش‌ها API مستقل ندارند و به همین دلیل در این صفحه عدد ساختگی نمایش داده نمی‌شود.
        </p>
      </div>
    </div>
  );
}
