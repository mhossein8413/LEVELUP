import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";

import { useProfile } from "../../features/Profile/hooks/useProfile";
import { useCategories } from "../../features/Profile/hooks/useCategories";
import { useUserInterests } from "../../features/Profile/hooks/useUserInterests";
import { useSaveUserInterests } from "../../features/Profile/hooks/useSaveUserInterests";

import ProfileIdentityCard from "../../features/Profile/components/ProfileIdentityCard";
import ProfileStats from "../../features/Profile/components/ProfileStats";
import ProfileTabs from "../../features/Profile/components/ProfileTabs";
import InterestsSelector from "../../features/Profile/components/InterestsSelector";
import ProfileSettings from "../../features/Profile/components/ProfileSettings";

import { useDashboard } from "../../features/dashboard/hooks/useDashboard";
import { useGamificationSummary } from "../../features/gamification/hooks/useGamification";
import WeeklyActivity from "../../features/dashboard/components/WeeklyActivity";
import HabitCalendarSections from "../../features/goals/components/HabitCalendarSections";

import Alert from "../../components/ui/Alert";

const PROFILE_TAB_IDS = ["overview", "challenges", "settings", "interests"];
const numberFormatter = new Intl.NumberFormat("fa-IR", {
  maximumFractionDigits: 2,
});

function formatNumber(value) {
  if (value === null || value === undefined || value === "") return "—";

  const number = Number(value);
  return Number.isFinite(number) ? numberFormatter.format(number) : "—";
}

function formatDuration(seconds = 0) {
  const totalSeconds = Number(seconds);

  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "—";

  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return `${formatNumber(hours)} ساعت و ${formatNumber(minutes)} دقیقه`;
  }

  return `${formatNumber(minutes)} دقیقه`;
}

function getTabFromSearchParams(searchParams) {
  const requestedTab = searchParams.get("tab");
  return PROFILE_TAB_IDS.includes(requestedTab) ? requestedTab : "overview";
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

function SummaryMetric({ title, value, description, icon, tone = "primary" }) {
  const tones = {
    primary: "bg-primary-fixed text-primary",
    secondary: "bg-secondary-container text-on-secondary-container",
    tertiary: "bg-tertiary-fixed text-on-tertiary-fixed",
    neutral: "bg-surface-container text-on-surface",
  };

  return (
    <article className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-outline-variant/20 bg-white p-4 shadow-sm sm:p-5">
      <div className="min-w-0">
        <p className="text-xs font-medium text-on-surface-variant">{title}</p>
        <p className="mt-2 break-words text-2xl font-black text-on-surface">
          {value}
        </p>
        <p className="mt-1 text-[11px] leading-5 text-on-surface-variant">
          {description}
        </p>
      </div>

      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}
      >
        <span className="material-symbols-outlined text-2xl">{icon}</span>
      </div>
    </article>
  );
}

function HabitProgressCard({ habit }) {
  const goal = getHabitGoal(habit);
  const hasPercent =
    goal?.progress_percent !== null &&
    goal?.progress_percent !== undefined &&
    Number.isFinite(Number(goal.progress_percent));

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

        <span
          className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${
            goal?.is_target_reached === true
              ? "bg-secondary-container text-on-secondary-container"
              : "bg-surface-container text-on-surface-variant"
          }`}
        >
          {goal?.is_target_reached === true ? "تکمیل‌شده" : "در حال پیگیری"}
        </span>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3 text-xs text-on-surface-variant">
          <span>{progressText}</span>
          {percent !== null && (
            <span className="shrink-0 font-bold">{formatNumber(percent)}٪</span>
          )}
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

function EmptyState({ icon, title, description }) {
  return (
    <div className="rounded-xl border border-dashed border-outline-variant bg-white px-5 py-10 text-center">
      <span className="material-symbols-outlined text-4xl text-outline">
        {icon}
      </span>
      <p className="mt-3 text-sm font-bold text-on-surface">{title}</p>
      {description && (
        <p className="mx-auto mt-2 max-w-xl text-xs leading-6 text-on-surface-variant">
          {description}
        </p>
      )}
    </div>
  );
}

function ProfilePage() {
  // The active profile tab is mirrored in the URL for direct links and browser navigation.
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() =>
    getTabFromSearchParams(searchParams)
  );

  // API queries
  const profileQuery = useProfile();
  const categoriesQuery = useCategories();
  const interestsQuery = useUserInterests();
  const saveMutation = useSaveUserInterests();
  const dashboardQuery = useDashboard();
  const gamificationQuery = useGamificationSummary();

  // Interests state
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectionInitialized, setSelectionInitialized] = useState(false);
  const [interestsModalOpen, setInterestsModalOpen] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  // API data
  const profileData = profileQuery.data;
  const savedInterests = Array.isArray(interestsQuery.data)
    ? interestsQuery.data
    : [];
  const categories = Array.isArray(categoriesQuery.data)
    ? categoriesQuery.data
    : [];

  const dashboard = dashboardQuery.data || {};
  const dashboardSummary = dashboard.summary || {};
  const weeklyActivity = Array.isArray(dashboard.weekly_activity)
    ? dashboard.weekly_activity
    : [];
  const habits = Array.isArray(dashboard.habits) ? dashboard.habits : [];

  // Keep the selected tab in sync when the URL changes, including browser back/forward.
  useEffect(() => {
    const nextTab = getTabFromSearchParams(searchParams);

    setActiveTab((currentTab) =>
      currentTab === nextTab ? currentTab : nextTab
    );
  }, [searchParams]);

  // Update the URL whenever the user changes the profile tab.
  const handleTabChange = (tab) => {
    if (!PROFILE_TAB_IDS.includes(tab)) return;

    setActiveTab(tab);

    const nextSearchParams = new URLSearchParams(searchParams);

    if (tab === "overview") {
      nextSearchParams.delete("tab");
    } else {
      nextSearchParams.set("tab", tab);
    }

    setSearchParams(nextSearchParams, { replace: true });
  };

  // Initialize saved interests after the first successful response.
  useEffect(() => {
    if (interestsQuery.isSuccess && !selectionInitialized) {
      setSelectedIds(savedInterests.map((item) => String(item.id)));
      setSelectionInitialized(true);
    }
  }, [interestsQuery.isSuccess, savedInterests, selectionInitialized]);

  // Lock body scrolling while the interests dialog is open.
  useEffect(() => {
    if (!interestsModalOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape" && !saveMutation.isPending) {
        setInterestsModalOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [interestsModalOpen, saveMutation.isPending]);

  // Compare current selections with the last successfully saved response.
  const savedIds = savedInterests
    .map((item) => String(item.id))
    .sort();
  const currentIds = [...selectedIds].sort();
  const isDirty =
    savedIds.length !== currentIds.length ||
    savedIds.some((id, index) => id !== currentIds[index]);

  const handleToggle = (categoryId) => {
    setSaveError("");
    setSaveSuccess("");

    setSelectedIds((previous) => {
      if (previous.includes(categoryId)) {
        return previous.filter((id) => id !== categoryId);
      }

      return [...previous, categoryId];
    });
  };

  const openInterestsModal = () => {
    setSaveError("");
    setSaveSuccess("");
    setSelectedIds(savedIds);
    setInterestsModalOpen(true);
  };

  const handleSaveInterests = async () => {
    setSaveError("");
    setSaveSuccess("");

    try {
      const interests = await saveMutation.mutateAsync(selectedIds);
      const nextInterests = Array.isArray(interests) ? interests : [];

      setSelectedIds(nextInterests.map((item) => String(item.id)));
      setSaveSuccess("علاقه‌مندی‌های شما با موفقیت ذخیره شدند.");
      setInterestsModalOpen(false);
    } catch (error) {
      setSaveError(
        error.response?.data?.message ||
          error.message ||
          "ذخیره علاقه‌مندی‌ها ناموفق بود."
      );
    }
  };

  // Initial profile loading state.
  if (profileQuery.isLoading) {
    return (
      <div
        dir="rtl"
        className="flex min-h-[60vh] flex-col items-center justify-center gap-4"
      >
        <span className="material-symbols-outlined animate-spin text-4xl text-primary">
          progress_activity
        </span>
        <p className="text-sm text-on-surface-variant">
          در حال دریافت اطلاعات پروفایل...
        </p>
      </div>
    );
  }

  // Profile loading error state.
  if (profileQuery.isError) {
    return (
      <div dir="rtl" className="mx-auto max-w-3xl pt-10">
        <Alert type="error">
          {profileQuery.error?.response?.data?.message ||
            "دریافت اطلاعات پروفایل ناموفق بود."}
        </Alert>
        <button
          type="button"
          onClick={() => profileQuery.refetch()}
          className="mt-4 text-sm font-semibold text-primary underline"
        >
          تلاش مجدد
        </button>
      </div>
    );
  }

  const dailyGoalsReached = dashboardSummary.daily_goals_reached;
  const dailyGoalsCount = dashboardSummary.daily_goals_count;
  const dashboardUnavailable = dashboardQuery.isError;

  return (
    <div dir="rtl" className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      {/* Page heading */}
      <header className="space-y-2">
        <div className="flex items-center gap-2 text-primary">
          <span className="material-symbols-outlined">account_circle</span>
          <span className="text-xs font-semibold">حساب کاربری</span>
        </div>
        <h1 className="text-2xl font-extrabold text-on-surface sm:text-3xl">
          پروفایل من
        </h1>
        <p className="text-sm leading-7 text-on-surface-variant">
          اطلاعات حساب، روند پیشرفت و تنظیمات شخصی خود را مدیریت کنید.
        </p>
      </header>

      {/* Profile identity hero */}
      <ProfileIdentityCard
        user={profileData?.user}
        profile={profileData?.profile}
      />

      {/* XP, level and streak statistics from the gamification API */}
      <ProfileStats
        gamification={gamificationQuery.data}
        isLoading={gamificationQuery.isLoading}
      />

      {gamificationQuery.isError && (
        <QueryError
          title="دریافت اطلاعات امتیاز و استمرار ناموفق بود."
          error={gamificationQuery.error}
          onRetry={() => gamificationQuery.refetch()}
        />
      )}

      {/* Profile navigation */}
      <ProfileTabs activeTab={activeTab} onChange={handleTabChange} />

      <section className="min-h-[350px]">
        {/* Overview: activity snapshot, weekly activity, current habits and calendar */}
        {activeTab === "overview" && (
          <div className="space-y-5">
            {dashboardUnavailable && (
              <QueryError
                title="دریافت خلاصه فعالیت‌ها ناموفق بود."
                error={dashboardQuery.error}
                onRetry={() => dashboardQuery.refetch()}
              />
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <SummaryMetric
                title="اهداف تکمیل‌شده امروز"
                value={
                  dashboardQuery.isLoading || dashboardUnavailable
                    ? "—"
                    : dailyGoalsCount !== null && dailyGoalsCount !== undefined
                      ? `${formatNumber(dailyGoalsReached)} از ${formatNumber(dailyGoalsCount)}`
                      : formatNumber(dailyGoalsReached)
                }
                description="پیشرفت اهداف روزانه ثبت‌شده برای امروز"
                icon="task_alt"
                tone="secondary"
              />

              <SummaryMetric
                title="فعالیت‌های امروز"
                value={
                  dashboardQuery.isLoading || dashboardUnavailable
                    ? "—"
                    : formatNumber(dashboardSummary.completed_activities_today)
                }
                description={`زمان فعالیت: ${
                  dashboardQuery.isLoading || dashboardUnavailable
                    ? "—"
                    : formatDuration(dashboardSummary.total_duration_seconds_today)
                }`}
                icon="schedule"
                tone="primary"
              />

              <SummaryMetric
                title="عادت‌های فعال امروز"
                value={
                  dashboardQuery.isLoading || dashboardUnavailable
                    ? "—"
                    : formatNumber(dashboardSummary.active_habits_count)
                }
                description="عادت‌های فعال و برنامه‌ریزی‌شده برای امروز"
                icon="track_changes"
                tone="tertiary"
              />
            </div>

            {/* Weekly activity chart */}
            <div className="rounded-2xl border border-outline-variant/20 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-2xl text-primary">
                  bar_chart
                </span>
                <div>
                  <h2 className="font-bold text-on-surface">فعالیت هفتگی</h2>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    مقایسه روند فعالیت‌های ثبت‌شده در روزهای هفته جاری
                  </p>
                </div>
              </div>

              {dashboardQuery.isLoading ? (
                <p className="py-8 text-center text-sm text-on-surface-variant">
                  در حال دریافت فعالیت‌های هفتگی...
                </p>
              ) : dashboardUnavailable ? (
                <p className="py-5 text-center text-sm text-on-surface-variant">
                  نمودار فعالیت هفتگی در دسترس نیست.
                </p>
              ) : (
                <WeeklyActivity days={weeklyActivity} />
              )}
            </div>

            {/* Active habits and current goals */}
            <div className="rounded-2xl border border-outline-variant/20 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-2xl text-primary">
                  checklist
                </span>
                <div>
                  <h2 className="font-bold text-on-surface">عادت‌ها و اهداف فعال</h2>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    وضعیت هدف فعال هر عادت در اولویت روزانه، هفتگی یا ماهانه
                  </p>
                </div>
              </div>

              {dashboardQuery.isLoading ? (
                <p className="py-8 text-center text-sm text-on-surface-variant">
                  در حال دریافت عادت‌ها و اهداف...
                </p>
              ) : dashboardUnavailable ? (
                <p className="py-5 text-center text-sm text-on-surface-variant">
                  فهرست عادت‌ها در دسترس نیست.
                </p>
              ) : habits.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {habits.map((habit) => (
                    <HabitProgressCard key={habit.id} habit={habit} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon="event_busy"
                  title="عادت برنامه‌ریزی‌شده‌ای برای امروز وجود ندارد."
                  description="عادت‌های فعال و زمان‌بندی‌شده در این بخش نمایش داده می‌شوند."
                />
              )}
            </div>

            {/* Weekly and monthly habit heatmap */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-2xl text-primary">
                  calendar_month
                </span>
                <div>
                  <h2 className="font-bold text-on-surface">
                    تقویم استمرار و حضور
                  </h2>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    نمای هفتگی و تقویم ماهانه پیشرفت عادت‌ها
                  </p>
                </div>
              </div>
              <HabitCalendarSections variant="dashboard" />
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-surface-container-low p-4">
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-xl text-secondary">
                info
              </span>
              <p className="text-xs leading-7 text-on-surface-variant">
                آمار فعالیت‌ها از API داشبورد و اطلاعات XP و استمرار از API گیمیفیکیشن دریافت می‌شوند. آمار پایبندی ۳۰روزه، نشان‌ها و اطلاعات مربی هوشمند تا زمان اتصال منبع داده واقعی در این صفحه به‌صورت عدد یا محتوای نمونه نمایش داده نمی‌شوند.
              </p>
            </div>
          </div>
        )}

        {/* Completed challenges: no fabricated challenge records or counts */}
        {activeTab === "challenges" && (
          <div className="space-y-4 rounded-2xl border border-outline-variant/20 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-fixed text-primary">
                <span className="material-symbols-outlined text-2xl">
                  workspace_premium
                </span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-on-surface">
                  کارنامه چالش‌های تکمیل‌شده
                </h2>
                <p className="mt-1 text-xs text-on-surface-variant">
                  چالش‌های موفق و پاداش‌های دریافت‌شده در این بخش قرار می‌گیرند.
                </p>
              </div>
            </div>

            <EmptyState
              icon="emoji_events"
              title="اطلاعات چالش‌های تکمیل‌شده هنوز در دسترس نیست."
              description="پس از اتصال API تاریخچه چالش‌ها، عنوان، تاریخ تکمیل و XP دریافتی هر چالش در این قسمت نمایش داده خواهد شد."
            />
          </div>
        )}

        {/* Settings and security */}
        {activeTab === "settings" && <ProfileSettings />}

        {/* User interests */}
        {activeTab === "interests" && (
          <div className="rounded-2xl border border-outline-variant/20 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-fixed text-primary">
                    <span className="material-symbols-outlined text-2xl">
                      favorite
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-on-surface">
                      علاقه‌مندی‌های من
                    </h2>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      دسته‌بندی‌های مورد علاقه شما
                    </p>
                  </div>
                </div>

                <span className="rounded-full bg-primary-fixed px-3 py-1.5 text-xs font-bold text-primary">
                  {formatNumber(savedInterests.length)} انتخاب
                </span>
              </div>

              {(categoriesQuery.isLoading || interestsQuery.isLoading) && (
                <p className="text-sm text-outline">
                  در حال دریافت علاقه‌مندی‌ها...
                </p>
              )}

              {(categoriesQuery.isError || interestsQuery.isError) && (
                <Alert type="error">
                  {categoriesQuery.error?.response?.data?.message ||
                    interestsQuery.error?.response?.data?.message ||
                    "دریافت علاقه‌مندی‌ها ناموفق بود."}
                </Alert>
              )}

              {!categoriesQuery.isLoading &&
                !interestsQuery.isLoading &&
                !categoriesQuery.isError &&
                !interestsQuery.isError && (
                  <div className="flex flex-wrap gap-2">
                    {savedInterests.length > 0 ? (
                      savedInterests.map((interest) => (
                        <div
                          key={interest.id}
                          className="flex items-center gap-2 rounded-xl bg-primary-fixed/50 px-3 py-2 text-sm font-semibold text-primary"
                        >
                          <span className="material-symbols-outlined text-lg">
                            {interest.icon || "category"}
                          </span>
                          {interest.name}
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-outline">
                        هنوز علاقه‌مندی‌ای ثبت نکرده‌اید.
                      </p>
                    )}
                  </div>
                )}

              <div className="flex justify-start border-t border-surface-highest pt-5">
                <button
                  type="button"
                  disabled={
                    categoriesQuery.isLoading ||
                    interestsQuery.isLoading ||
                    categoriesQuery.isError ||
                    interestsQuery.isError
                  }
                  onClick={openInterestsModal}
                  className="flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="material-symbols-outlined">edit</span>
                  مدیریت علاقه‌مندی‌ها
                </button>
              </div>

              {saveSuccess && <Alert type="success">{saveSuccess}</Alert>}
            </div>
          </div>
        )}
      </section>

      {/* Interests selector modal */}
      {interestsModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="interests-modal-title"
            onMouseDown={(event) => {
              if (
                event.target === event.currentTarget &&
                !saveMutation.isPending
              ) {
                setInterestsModalOpen(false);
              }
            }}
          >
            <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-surface p-4 shadow-2xl sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <h2
                    id="interests-modal-title"
                    className="text-lg font-bold text-on-surface"
                  >
                    مدیریت علاقه‌مندی‌ها
                  </h2>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    دسته‌بندی‌های مورد علاقه خود را انتخاب کنید.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => setInterestsModalOpen(false)}
                  aria-label="بستن"
                  className="rounded-lg p-2 text-outline hover:bg-surface-container disabled:opacity-40"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <InterestsSelector
                categories={categories}
                selectedIds={selectedIds}
                onToggle={handleToggle}
                onSave={handleSaveInterests}
                isLoading={false}
                isSaving={saveMutation.isPending}
                saveError={saveError}
                saveSuccess=""
                isDirty={isDirty}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export default ProfilePage;
