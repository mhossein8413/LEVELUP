
import { useState } from "react";
import { useWeeklyMatrix } from "../hooks/useGoalsData";

const STATUS = {
  completed: {
    label: "تکمیل شده",
    symbol: "✓",
    style: "bg-emerald-100 text-emerald-700",
  },
  in_progress: {
    label: "در حال انجام",
    symbol: "◐",
    style: "bg-blue-100 text-blue-700",
  },
  missed: {
    label: "از دست رفته",
    symbol: "×",
    style: "bg-red-100 text-red-700",
  },
  pending: {
    label: "در انتظار",
    symbol: "○",
    style: "bg-amber-100 text-amber-700",
  },
  upcoming: {
    label: "آینده",
    symbol: "◷",
    style: "bg-indigo-50 text-indigo-600",
  },
  not_scheduled: {
    label: "بدون برنامه",
    symbol: "—",
    style: "bg-slate-100 text-slate-400",
  },
  not_active: {
    label: "غیرفعال",
    symbol: "–",
    style: "bg-slate-100 text-slate-400",
  },
};

const numberFormatter = new Intl.NumberFormat("fa-IR");

function formatJalaliDate(isoDate, options = {}) {
  if (!isoDate) return "";

  const date = new Date(`${isoDate}T12:00:00Z`);

  return new Intl.DateTimeFormat(
    "fa-IR-u-ca-persian",
    {
      day: options.day ?? "numeric",
      month: options.month ?? "short",
      year: options.year,
      timeZone: "UTC",
    }
  ).format(date);
}

function addDays(isoDate, amount) {
  const date = new Date(`${isoDate}T12:00:00Z`);

  date.setUTCDate(date.getUTCDate() + amount);

  return date.toISOString().slice(0, 10);
}

function formatValue(value) {
  return numberFormatter.format(value ?? 0);
}

function getProgressText(day) {
  if (day.target_value == null) return null;

  return `${formatValue(day.current_value)} از ${formatValue(
    day.target_value
  )} ${day.unit || ""}`;
}

function StatusCell({ day }) {
  const status = STATUS[day?.status] || STATUS.not_scheduled;

  return (
    <td className="min-w-[88px] border-b border-slate-100 px-2 py-3 text-center">

      <div
        title={`${status.label}${
          day?.progress_percent != null
            ? ` - ${formatValue(day.progress_percent)}٪`
            : ""
        }`}
        className="flex flex-col items-center gap-1"
      >

        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-lg font-bold ${status.style}`}
        >
          {status.symbol}
        </span>

        {day?.progress_percent != null && (
          <span className="text-[10px] text-slate-400">
            {formatValue(day.progress_percent)}٪
          </span>
        )}

      </div>

    </td>
  );
}

export default function WeeklyHabitMatrix() {
  const [weekOf, setWeekOf] = useState(null);

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useWeeklyMatrix(weekOf);

  const week = data?.week;
  const habits = data?.habits || [];
  const summary = data?.summary || {};

  const weekDays = week?.days || [];

  const goToWeek = (direction) => {
    if (!week?.start_date) return;

    setWeekOf(
      addDays(week.start_date, direction * 7)
    );
  };

  const goToCurrentWeek = () => {
    setWeekOf(null);
  };

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-slate-100 bg-white p-6 text-center">

        <span className="material-symbols-outlined animate-spin text-3xl text-indigo-600">
          progress_activity
        </span>

        <p className="mt-2 text-sm text-slate-500">
          در حال دریافت ماتریس هفتگی...
        </p>

      </section>
    );
  }

  if (isError) {
    return (
      <section className="rounded-2xl border border-red-100 bg-white p-6 text-center">

        <p className="text-sm text-red-600">
          {error?.response?.data?.message ||
            error?.message ||
            "دریافت ماتریس هفتگی ناموفق بود."}
        </p>

        <button
          type="button"
          onClick={() => refetch()}
          className="mt-3 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          تلاش مجدد
        </button>

      </section>
    );
  }

  return (
    <section
      dir="rtl"
      className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm"
    >

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">

        <div>

          <div className="flex items-center gap-2">

            <span className="material-symbols-outlined text-2xl text-indigo-600">
              view_week
            </span>

            <h2 className="text-lg font-bold text-slate-800">
              ماتریس پیشرفت هفته
            </h2>

          </div>

          <p className="mt-2 text-xs text-slate-400">
            وضعیت انجام عادت‌ها در طول هفته
          </p>

        </div>


        {/* Week Navigation */}
        <div className="flex items-center gap-2">

          <button
            type="button"
            onClick={() => goToWeek(-1)}
            aria-label="هفته قبل"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
          >
            <span className="material-symbols-outlined">
              chevron_right
            </span>
          </button>

          <div className="min-w-[150px] text-center">

            <p className="text-sm font-bold text-slate-700">
              {formatJalaliDate(week?.start_date)}
              {" تا "}
              {formatJalaliDate(week?.end_date)}
            </p>

          </div>

          <button
            type="button"
            onClick={() => goToWeek(1)}
            aria-label="هفته بعد"
            disabled={week?.end_date >= week?.today}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="material-symbols-outlined">
              chevron_left
            </span>
          </button>

          <button
            type="button"
            onClick={goToCurrentWeek}
            className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
          >
            هفته جاری
          </button>

        </div>

      </div>


      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 border-b border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-4">

        <div>
          <p className="text-xs text-slate-400">
            عادت فعال
          </p>
          <p className="mt-1 font-bold text-slate-800">
            {formatValue(summary.active_habits_count)}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-400">
            روزهای ارزیابی‌شده
          </p>
          <p className="mt-1 font-bold text-slate-800">
            {formatValue(summary.evaluated_days)}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-400">
            روزهای تکمیل‌شده
          </p>
          <p className="mt-1 font-bold text-emerald-700">
            {formatValue(summary.completed_days)}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-400">
            روزهای ازدست‌رفته
          </p>
          <p className="mt-1 font-bold text-red-600">
            {formatValue(summary.missed_days)}
          </p>
        </div>

      </div>


      {/* Table */}
      {habits.length > 0 ? (

        <div className="overflow-x-auto">

          <table className="w-full min-w-[760px] border-collapse">

            <thead>

              <tr className="bg-slate-50">

                <th className="sticky right-0 z-10 min-w-[180px] border-b border-l border-slate-100 bg-slate-50 px-4 py-3 text-right text-xs font-bold text-slate-500">
                  عادت
                </th>

                {weekDays.map((day) => (

                  <th
                    key={day.date}
                    className={`min-w-[88px] border-b border-slate-100 px-2 py-3 text-center ${
                      day.is_today ? "bg-indigo-50" : ""
                    }`}
                  >

                    <p className="text-xs font-semibold text-slate-500">
                      {day.weekday_name}
                    </p>

                    <p
                      className={`mt-1 text-sm font-bold ${
                        day.is_today
                          ? "text-indigo-700"
                          : "text-slate-700"
                      }`}
                    >
                      {formatJalaliDate(day.date, {
                        day: "numeric",
                      })}
                    </p>

                    {day.is_today && (
                      <span className="mt-1 block text-[10px] text-indigo-600">
                        امروز
                      </span>
                    )}

                  </th>

                ))}

              </tr>

            </thead>


            <tbody>

              {habits.map((habit) => {

                const dayMap = new Map(
                  (habit.days || []).map((day) => [
                    day.date,
                    day,
                  ])
                );

                return (
                  <tr
                    key={habit.id}
                    className="transition hover:bg-slate-50/70"
                  >

                    <th className="sticky right-0 z-10 border-b border-l border-slate-100 bg-white px-4 py-3 text-right">

                      <p className="text-sm font-semibold text-slate-700">
                        {habit.title}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-400">
                        {habit.activity_type_name}
                      </p>

                    </th>

                    {weekDays.map((day) => {

                      const habitDay = dayMap.get(day.date);

                      return (
                        <StatusCell
                          key={day.date}
                          day={habitDay}
                        />
                      );
                    })}

                  </tr>
                );
              })}

            </tbody>

          </table>

        </div>

      ) : (

        <div className="px-5 py-12 text-center">

          <span className="material-symbols-outlined text-4xl text-slate-300">
            event_note
          </span>

          <p className="mt-3 font-semibold text-slate-600">
            در این هفته عادتی برای نمایش وجود ندارد.
          </p>

        </div>

      )}


      {/* Legend */}
      <div className="flex flex-wrap gap-x-5 gap-y-3 border-t border-slate-100 p-4">

        {[
          "completed",
          "in_progress",
          "missed",
          "pending",
          "upcoming",
          "not_scheduled",
        ].map((key) => (

          <div
            key={key}
            className="flex items-center gap-2"
          >

            <span
              className={`flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold ${STATUS[key].style}`}
            >
              {STATUS[key].symbol}
            </span>

            <span className="text-xs text-slate-500">
              {STATUS[key].label}
            </span>

          </div>

        ))}

      </div>

      {isFetching && (
        <div className="px-4 pb-3 text-left text-xs text-slate-400">
          در حال به‌روزرسانی...
        </div>
      )}

    </section>
  );
}
