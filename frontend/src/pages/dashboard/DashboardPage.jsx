
import { useNavigate } from "react-router-dom";

import { useDashboard } from "../../features/dashboard/hooks/useDashboard";

import DashboardHeader from "../../features/dashboard/components/DashboardHeader";
import DashboardSummary from "../../features/dashboard/components/DashboardSummary";

import ActiveChallenges from "../../features/dashboard/components/ActiveChallenges";
import HabitsOverview from "../../features/dashboard/components/HabitsOverview";
import WeeklyActivity from "../../features/dashboard/components/WeeklyActivity";

import LatestBadges from "../../features/dashboard/components/LatestBadges";
import FriendsLeaderboard from "../../features/dashboard/components/FriendsLeaderboard";

import HabitCalendarSections from "../../features/goals/components/HabitCalendarSections";

import Alert from "../../components/ui/Alert";


function DashboardPage() {
  const navigate = useNavigate();

  const openChallenge = (challenge) => {
    navigate(`/challenges/${challenge.id}`, {
      state: { challenge, from: "/dashboard" },
    });
  };

  const {
    data: dashboard,
    isLoading,
    isError,
    error,
    refetch,
  } = useDashboard();


  // Loading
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


  // Error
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


  // Dashboard data
  const habits = dashboard?.habits || [];
  const weeklyActivity = dashboard?.weekly_activity || [];


  return (
    <div
      dir="rtl"
      className="mx-auto w-full max-w-7xl space-y-6"
    >

      {/* Welcome */}
      <DashboardHeader dashboard={dashboard} />


      {/* Summary */}
      <DashboardSummary summary={dashboard?.summary || {}} />


      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">


        {/* RIGHT COLUMN */}

        <main className="min-w-0 space-y-6 xl:col-span-8">


          {/* فقط یک بخش چالش فعال */}

          <ActiveChallenges
            challenges={dashboard?.active_challenges}
            onOpenChallenge={openChallenge}
          />


          {/* بخش اهداف و عادت‌ها - متصل به Dashboard API */}

          <HabitsOverview
            habits={habits}
          />


        </main>


        {/* LEFT COLUMN */}

        <aside className="min-w-0 space-y-4 xl:col-span-4">


          {/* Weekly Matrix + Monthly Heatmap */}

          <HabitCalendarSections
            variant="dashboard"
          />


          {/* Weekly Activity */}

          <WeeklyActivity
            days={weeklyActivity}
          />


          {/* Latest Badges */}

          <LatestBadges
            badges={dashboard?.latest_badges}
          />


          {/* Friends Leaderboard */}

          <FriendsLeaderboard
            friends={dashboard?.friends_leaderboard}
            currentUserId={dashboard?.user?.id}
          />


        </aside>

      </div>


      {/* Information */}

      <div className="flex items-start gap-2 rounded-xl border border-slate-100 bg-white px-4 py-3">

        <span className="material-symbols-outlined text-lg text-indigo-600">
          info
        </span>

        <p className="text-xs leading-6 text-slate-500">
          آمار بر اساس فعالیت‌های تکمیل‌شده محاسبه می‌شود.
          وضعیت تأیید فعالیت‌ها در محاسبات فعلی داشبورد فیلتر نمی‌شود.
        </p>

      </div>

    </div>
  );
}

export default DashboardPage;
