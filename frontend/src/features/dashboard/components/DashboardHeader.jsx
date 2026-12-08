
function formatDate(dateString) {
  if (!dateString) return "";

  return new Intl.DateTimeFormat("fa-IR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${dateString}T12:00:00`));
}

function formatDuration(seconds = 0) {
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return `${hours} ساعت و ${minutes} دقیقه`;
  }

  return `${minutes} دقیقه`;
}

export default function DashboardHeader({ dashboard }) {
  const { user, date, summary } = dashboard;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">

      <div className="pointer-events-none absolute -left-12 -top-12 h-56 w-56 rounded-full bg-indigo-100/70 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-16 right-1/3 h-48 w-48 rounded-full bg-emerald-100/70 blur-3xl" />

      <div className="relative z-10 flex flex-col justify-between gap-6 xl:flex-row xl:items-center">

        <div className="max-w-2xl space-y-3">

          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-4 py-1.5 text-xs font-semibold text-indigo-700">
            <span className="material-symbols-outlined text-base">
              verified
            </span>
            هر روز بهتر از دیروز
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-800 sm:text-3xl">
            سلام، {user?.name || "دوست عزیز"}!
            <span className="mr-2">☀️</span>
          </h1>

          <p className="text-sm leading-7 text-slate-500 sm:text-base">
            آماده‌ای امروز یک قدم از دیروزت بهتر باشی؟
            پیشرفت‌های کوچک تو، مسیر موفقیتت را می‌سازند.
          </p>

          <div className="inline-flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-2 text-xs font-medium text-slate-600">
            <span className="material-symbols-outlined text-lg text-indigo-600">
              calendar_today
            </span>
            {formatDate(date)}
          </div>

        </div>

        {/* Today's performance */}
        <div className="w-full rounded-2xl border border-slate-100 bg-slate-50/90 p-5 xl:max-w-sm">

          <div className="mb-4 flex items-center gap-2">
            <span className="material-symbols-outlined text-xl text-indigo-600">
              today
            </span>

            <span className="text-sm font-bold text-slate-700">
              عملکرد امروز
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">

            <div>
              <p className="text-2xl font-extrabold text-indigo-700">
                {summary.completed_activities_today}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                فعالیت تکمیل‌شده
              </p>
            </div>

            <div>
              <p className="text-lg font-extrabold text-emerald-700">
                {formatDuration(summary.total_duration_seconds_today)}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                مدت فعالیت
              </p>
            </div>

          </div>

        </div>

      </div>

    </section>
  );
}
