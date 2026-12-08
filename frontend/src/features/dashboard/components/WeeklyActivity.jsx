
function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR").format(value ?? 0);
}

function formatDuration(seconds = 0) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours > 0) {
    return `${formatNumber(hours)} ساعت و ${formatNumber(remainingMinutes)} دقیقه`;
  }

  return `${formatNumber(minutes)} دقیقه`;
}

function getDayLabel(dateString) {
  const date = new Date(`${dateString}T12:00:00`);

  return new Intl.DateTimeFormat("fa-IR", {
    weekday: "short",
  }).format(date);
}

export default function WeeklyActivity({ days = [] }) {
  const totalActivities = days.reduce(
    (total, day) => total + day.activity_count,
    0
  );

  const totalDuration = days.reduce(
    (total, day) => total + day.duration_seconds,
    0
  );

  const maxActivities = Math.max(
    ...days.map((day) => day.activity_count),
    1
  );

  const hasActivity = totalActivities > 0;

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between gap-2">

        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-2xl text-indigo-600">
            bar_chart
          </span>

          <h2 className="font-bold text-slate-800">
            فعالیت هفتگی
          </h2>
        </div>

        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
          {formatNumber(totalActivities)} فعالیت
        </span>

      </div>

      {/* Weekly bars: Saturday through Friday */}
      <div className="mt-7 grid grid-cols-7 items-end gap-2">

        {days.map((day) => {
          const isToday = day.is_today;

          const height = day.activity_count === 0
            ? 4
            : Math.max(
                12,
                (day.activity_count / maxActivities) * 100
              );

          return (
            <div
              key={day.date}
              className="flex min-w-0 flex-col items-center gap-2"
              title={`${day.date} | ${formatNumber(day.activity_count)} فعالیت`}
            >

              <span className="text-[10px] font-semibold text-slate-500">
                {formatNumber(day.activity_count)}
              </span>

              <div className="flex h-28 w-full items-end justify-center overflow-hidden rounded-t-lg bg-slate-50">

                <div
                  className={`w-full rounded-t-lg transition-all duration-500 ${
                    isToday
                      ? "bg-indigo-600"
                      : day.activity_count > 0
                        ? "bg-emerald-500"
                        : "bg-slate-200"
                  }`}
                  style={{ height: `${height}%` }}
                />

              </div>

              <span className={`text-[10px] font-bold ${
                isToday ? "text-indigo-700" : "text-slate-500"
              }`}>
                {getDayLabel(day.date)}
              </span>

            </div>
          );
        })}

      </div>

      {!hasActivity && (
        <p className="mt-5 rounded-xl bg-slate-50 p-3 text-center text-xs leading-6 text-slate-500">
          هنوز فعالیت تکمیل‌شده‌ای در این هفته ثبت نشده است.
        </p>
      )}

      <div className="mt-5 border-t border-slate-100 pt-4">

        <div className="flex items-center justify-between gap-3">

          <div>
            <p className="text-xs text-slate-400">
              مجموع زمان فعالیت این هفته
            </p>

            <p className="mt-1 font-bold text-slate-800">
              {formatDuration(totalDuration)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-[10px] text-slate-500">
              فعالیت ثبت‌شده
            </span>
          </div>

        </div>

      </div>

    </section>
  );
}
