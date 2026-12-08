
function formatDuration(seconds = 0) {
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return hours > 0
    ? `${hours} ساعت و ${minutes} دقیقه`
    : `${minutes} دقیقه`;
}

const cards = [
  {
    key: "goals",
    title: "اهداف انجام‌شده امروز",
    icon: "task_alt",
    color: "bg-emerald-50 text-emerald-600",
  },
  {
    key: "duration",
    title: "مدت فعالیت امروز",
    icon: "schedule",
    color: "bg-indigo-50 text-indigo-600",
  },
  {
    key: "activities",
    title: "فعالیت‌های تکمیل‌شده",
    icon: "check_circle",
    color: "bg-purple-50 text-purple-600",
  },
  {
    key: "habits",
    title: "عادت‌های فعال",
    icon: "track_changes",
    color: "bg-amber-50 text-amber-600",
  },
];

export default function DashboardSummary({ summary }) {
  const values = {
    goals: {
      value: `${summary.daily_goals_reached} از ${summary.daily_goals_count}`,
      description:
        summary.daily_goals_count > 0
          ? `${summary.daily_goals_count} هدف روزانه`
          : "هنوز هدف روزانه‌ای تعریف نشده",
    },

    duration: {
      value: formatDuration(summary.total_duration_seconds_today),
      description: "مجموع زمان فعالیت‌های امروز",
    },

    activities: {
      value: summary.completed_activities_today,
      description: "فعالیت ثبت‌شده با وضعیت تکمیل",
    },

    habits: {
      value: summary.active_habits_count,
      description: "عادت فعال در حساب کاربری",
    },
  };

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

      {cards.map((card) => (
        <div
          key={card.key}
          className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
        >

          <div className="flex items-center justify-between gap-3">

            <span className="text-sm font-semibold text-slate-500">
              {card.title}
            </span>

            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.color}`}
            >
              <span className="material-symbols-outlined text-xl">
                {card.icon}
              </span>
            </div>

          </div>

          <div className="mt-5">

            <p className="break-words text-2xl font-extrabold text-slate-800">
              {values[card.key].value}
            </p>

            <p className="mt-2 text-xs leading-5 text-slate-400">
              {values[card.key].description}
            </p>

          </div>

        </div>
      ))}

    </section>
  );
}
