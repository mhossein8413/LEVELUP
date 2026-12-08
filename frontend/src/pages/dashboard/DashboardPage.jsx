
import { useDashboard } from "../../features/dashboard/hooks/useDashboard";

import DashboardHeader from "../../features/dashboard/components/DashboardHeader";
import DashboardSummary from "../../features/dashboard/components/DashboardSummary";
import HabitsOverview from "../../features/dashboard/components/HabitsOverview";
import WeeklyActivity from "../../features/dashboard/components/WeeklyActivity";

import Alert from "../../components/ui/Alert";

function DashboardPage() {
  const {
    data: dashboard,
    isLoading,
    isError,
    error,
    refetch,
  } = useDashboard();

  // Loading state
  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">

        <span className="material-symbols-outlined animate-spin text-4xl text-indigo-600">
          progress_activity
        </span>

        <p className="text-sm text-slate-500">
          در حال دریافت اطلاعات داشبورد...
        </p>

      </div>
    );
  }

  // Error state
  if (isError) {
    return (
      <div className="mx-auto max-w-3xl pt-10">

        <Alert type="error">
          {error?.response?.data?.message ||
            error?.message ||
            "دریافت اطلاعات داشبورد ناموفق بود."}
        </Alert>

        <button
          type="button"
          onClick={() => refetch()}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          تلاش مجدد
        </button>

      </div>
    );
  }

  return (
    <div dir="rtl" className="mx-auto w-full max-w-7xl space-y-6">

      {/* Welcome section */}
      <DashboardHeader dashboard={dashboard} />

      {/* Summary cards */}
      <DashboardSummary summary={dashboard.summary} />

      {/* Main dashboard content */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">

        {/* Habits */}
        <div className="min-w-0 xl:col-span-8">
          <HabitsOverview habits={dashboard.habits} />
        </div>

        {/* Weekly activity */}
        <aside className="min-w-0 xl:col-span-4">
          <WeeklyActivity days={dashboard.weekly_activity} />
        </aside>

      </div>

      {/* Calculation information */}
      <div className="flex items-start gap-2 rounded-xl border border-slate-100 bg-white px-4 py-3">

        <span className="material-symbols-outlined text-lg text-indigo-600">
          info
        </span>

        <p className="text-xs leading-6 text-slate-500">
          آمار بر اساس فعالیت‌های تکمیل‌شده محاسبه می‌شود.
          وضعیت تأیید فعالیت‌ها در این محاسبات فیلتر نمی‌شود.
        </p>

      </div>

    </div>
  );
}

export default DashboardPage;
