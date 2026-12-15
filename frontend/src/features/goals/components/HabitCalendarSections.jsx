
import { useEffect, useMemo, useState } from "react";

import {
  useWeeklyMatrix,
  useMonthlyHeatmap,
} from "../hooks/useGoalsData";

import WeeklyHabitMatrix from "./WeeklyHabitMatrix";
import MonthlyHeatmap from "./MonthlyHeatmap";


/* =====================================
   Persian date helpers
===================================== */

const PERSIAN_MONTHS = [
  "فروردین", "اردیبهشت", "خرداد", "تیر",
  "مرداد", "شهریور", "مهر", "آبان",
  "آذر", "دی", "بهمن", "اسفند",
];

const WEEKDAYS_SHORT = [
  "ش", "ی", "د", "س", "چ", "پ", "ج",
];

const faNumber = new Intl.NumberFormat("fa-IR");

const jalaliFormatter = new Intl.DateTimeFormat(
  "en-US-u-ca-persian-nu-latn",
  {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  }
);

function getJalaliParts(date) {
  const parts = jalaliFormatter.formatToParts(date);
  const result = {};

  parts.forEach((part) => {
    if (["year", "month", "day"].includes(part.type)) {
      result[part.type] = Number(part.value);
    }
  });

  return result;
}

function getCurrentJalaliMonth() {
  const parts = new Intl.DateTimeFormat(
    "en-US-u-ca-persian-nu-latn",
    {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }
  ).formatToParts(new Date());

  const result = {};

  parts.forEach((part) => {
    if (["year", "month"].includes(part.type)) {
      result[part.type] = Number(part.value);
    }
  });

  return {
    year: result.year,
    month: result.month,
  };
}

function toISODate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getJalaliMonthData(year, month) {
  const start = Date.UTC(year + 621, 0, 1);
  const oneDay = 86400000;

  const days = [];

  for (let i = 0; i < 450; i++) {
    const date = new Date(start + i * oneDay);
    const parts = getJalaliParts(date);

    if (parts.year !== year || parts.month !== month) {
      continue;
    }

    days.push({
      date: toISODate(date),
      day: parts.day,
      weekday: (date.getUTCDay() + 1) % 7,
    });
  }

  if (days.length === 0) {
    return {
      days: [],
      cells: [],
      firstGregorianMonth: null,
      lastGregorianMonth: null,
    };
  }

  const firstDay = days[0];

  const cells = [
    ...Array(firstDay.weekday).fill(null),
    ...days,
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return {
    days,
    cells,
    firstGregorianMonth: days[0].date.slice(0, 7),
    lastGregorianMonth: days[days.length - 1].date.slice(0, 7),
  };
}

function formatJalaliDay(isoDate) {
  const date = new Date(`${isoDate}T12:00:00Z`);

  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function getMonthTitle(year, month) {
  return `${PERSIAN_MONTHS[month - 1]} ${faNumber.format(year)}`;
}


/* =====================================
   Status styles
===================================== */

const STATUS_PREVIEW = {
  completed: {
    label: "تکمیل‌شده",
    symbol: "✓",
    className: "bg-emerald-700 text-white",
  },

  in_progress: {
    label: "در حال انجام",
    symbol: "◐",
    className: "bg-indigo-200 text-indigo-800",
  },

  missed: {
    label: "از دست رفته",
    symbol: "×",
    className: "bg-rose-200 text-rose-700",
  },

  pending: {
    label: "در انتظار",
    symbol: "○",
    className: "bg-amber-100 text-amber-700",
  },

  upcoming: {
    label: "آینده",
    symbol: "–",
    className: "bg-slate-100 text-slate-500",
  },

  not_scheduled: {
    label: "بدون برنامه",
    symbol: "–",
    className: "bg-slate-100 text-slate-400",
  },

  not_active: {
    label: "غیرفعال",
    symbol: "–",
    className: "bg-slate-100 text-slate-300",
  },
};

const HEATMAP_COLORS = {
  full: "bg-emerald-800",
  high: "bg-emerald-600",
  medium: "bg-emerald-400",
  low: "bg-emerald-200",
  none: "bg-rose-200",
  upcoming: "bg-indigo-100",
  not_applicable: "bg-slate-100",
};


/* =====================================
   Compact Weekly Preview
===================================== */

function WeeklyPreview({
  data,
  onViewFull,
}) {
  const week = data?.week;
  const habits = data?.habits || [];
  const summary = data?.summary || {};
  const days = week?.days || [];

  const visibleHabits = habits.slice(0, 6);

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">

      {/* Header */}
      <div className="flex flex-col gap-3 px-4 py-4">

        <div className="flex items-center gap-2">

          <span className="material-symbols-outlined text-xl text-indigo-600">
            calendar_view_week
          </span>

          <h3 className="text-sm font-bold text-slate-800">
            ماتریس پیشرفت هفته
          </h3>

        </div>

        <div className="flex items-center justify-between gap-2">

          <span className="text-xs text-slate-400">
            وضعیت عادت‌ها در طول هفته
          </span>

          <div className="flex shrink-0 items-center gap-2">

            <span className="whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700">
              {summary.completion_rate != null
                ? `${faNumber.format(summary.completion_rate)}٪`
                : "—"}
            </span>

            <button
              type="button"
              onClick={onViewFull}
              className="whitespace-nowrap rounded-lg bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
            >
              مشاهده کامل
            </button>

          </div>

        </div>

      </div>


      {/* Matrix */}
      {habits.length > 0 ? (

        <div className="overflow-x-auto px-2 pb-3">

          <table className="w-full table-fixed border-collapse">

            <thead>

              <tr>

                <th className="w-[76px] border-b border-slate-100 px-1 py-2 text-right text-[10px] font-medium text-slate-400 sm:w-[90px]">
                  عادت
                </th>

                {days.map((day, index) => (

                  <th
                    key={day.date}
                    className={`border-b border-slate-100 px-0.5 py-2 text-center ${
                      day.is_today ? "bg-indigo-50" : ""
                    }`}
                  >

                    <span className="block text-[9px] text-slate-400">
                      {WEEKDAYS_SHORT[index]}
                    </span>

                    <span className="mt-1 block text-[10px] font-bold text-slate-600">
                      {formatJalaliDay(day.date)}
                    </span>

                  </th>

                ))}

              </tr>

            </thead>


            <tbody>

              {visibleHabits.map((habit) => {

                const dayMap = new Map(
                  (habit.days || []).map((day) => [
                    day.date,
                    day,
                  ])
                );

                return (
                  <tr key={habit.id}>

                    <td className="border-b border-slate-50 px-1 py-2">

                      <p
                        className="truncate text-[10px] font-semibold text-slate-700"
                        title={habit.title}
                      >
                        {habit.title}
                      </p>

                    </td>

                    {days.map((day) => {

                      const habitDay = dayMap.get(day.date);

                      const status =
                        STATUS_PREVIEW[habitDay?.status] ||
                        STATUS_PREVIEW.not_scheduled;

                      return (
                        <td
                          key={day.date}
                          className="border-b border-slate-50 px-0.5 py-2 text-center"
                        >

                          <span
                            title={status.label}
                            className={`mx-auto flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${status.className}`}
                          >
                            {status.symbol}
                          </span>

                        </td>
                      );
                    })}

                  </tr>
                );
              })}

            </tbody>

          </table>


          {habits.length > visibleHabits.length && (
            <p className="px-2 pt-2 text-[10px] text-slate-400">
              {faNumber.format(
                habits.length - visibleHabits.length
              )} عادت دیگر در نمایش کامل
            </p>
          )}

        </div>

      ) : (

        <div className="px-4 py-7 text-center text-xs text-slate-400">
          هنوز عادتی برای نمایش وجود ندارد.
        </div>

      )}


      {/* Legend */}
      <div className="flex flex-wrap gap-x-3 gap-y-2 border-t border-slate-100 px-4 py-3">

        {["completed", "in_progress", "missed"].map((key) => (

          <div
            key={key}
            className="flex items-center gap-1.5"
          >

            <span
              className={`h-2.5 w-2.5 rounded-full ${STATUS_PREVIEW[key].className.split(" ")[0]}`}
            />

            <span className="text-[10px] text-slate-500">
              {STATUS_PREVIEW[key].label}
            </span>

          </div>

        ))}

      </div>

    </div>
  );
}


/* =====================================
   Compact Monthly Preview
===================================== */

function MonthlyPreview({
  month,
  days = [],
  summary = {},
  onViewFull,
  compact = false,
}) {
  const calendarCells = month?.cells || [];

  const dayMap = new Map(
    days.map((day) => [day.date, day])
  );

  const cellHeight = compact
    ? "h-6"
    : "h-7 sm:h-8";

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">

      {/* Header */}
      <div className="flex flex-col gap-3 px-4 py-4">

        <div className="flex items-center gap-2">

          <span className="material-symbols-outlined text-xl text-emerald-700">
            calendar_month
          </span>

          <h3 className="text-sm font-bold text-slate-800">
            نقشه حرارتی ماهانه
          </h3>

        </div>

        <div className="flex items-center justify-between gap-2">

          <span className="text-xs text-slate-400">
            میزان پایبندی روزانه
          </span>

          <div className="flex shrink-0 items-center gap-2">

            <span className="whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-1.5 text-[10px] font-bold text-emerald-800">
              {summary.average_completion_rate != null
                ? `${faNumber.format(summary.average_completion_rate)}٪`
                : "—"}
            </span>

            <button
              type="button"
              onClick={onViewFull}
              className="whitespace-nowrap rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100"
            >
              مشاهده کامل
            </button>

          </div>

        </div>

      </div>


      {/* Calendar */}
      <div className="px-3 pb-3">

        <div className="mb-2 grid grid-cols-7 gap-1">

          {WEEKDAYS_SHORT.map((day, index) => (

            <div
              key={index}
              className="py-1 text-center text-[9px] font-bold text-slate-400"
            >
              {day}
            </div>

          ))}

        </div>


        <div className="grid grid-cols-7 gap-1">

          {calendarCells.map((cell, index) => {

            if (!cell) {
              return (
                <div
                  key={`empty-${index}`}
                  className={cellHeight}
                />
              );
            }

            const day = dayMap.get(cell.date);

            const intensity =
              day?.intensity || "not_applicable";

            const color =
              HEATMAP_COLORS[intensity] ||
              HEATMAP_COLORS.not_applicable;

            const textColor =
              ["full", "high"].includes(intensity)
                ? "text-white"
                : "text-slate-600";

            return (
              <div
                key={cell.date}
                title={`${faNumber.format(cell.day)}: ${
                  day?.completion_rate != null
                    ? `${faNumber.format(day.completion_rate)}٪`
                    : "بدون داده"
                }`}
                className={`relative flex ${cellHeight} min-w-0 items-center justify-center rounded-md text-[10px] font-semibold ${color} ${textColor}`}
              >

                {faNumber.format(cell.day)}

                {day?.is_today && (
                  <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-current" />
                )}

              </div>
            );
          })}

        </div>

      </div>


      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">

        <span className="text-[10px] font-semibold text-slate-600">
          {getMonthTitle(month.year, month.month)}
        </span>

        <div className="flex items-center gap-1">

          <span className="text-[9px] text-slate-400">
            کمتر
          </span>

          {[
            "bg-slate-100",
            "bg-rose-200",
            "bg-emerald-200",
            "bg-emerald-400",
            "bg-emerald-600",
            "bg-emerald-800",
          ].map((color) => (

            <span
              key={color}
              className={`h-2.5 w-2.5 rounded-sm ${color}`}
            />

          ))}

          <span className="text-[9px] text-slate-400">
            بیشتر
          </span>

        </div>

      </div>

    </div>
  );
}


/* =====================================
   Full Calendar Modal
===================================== */

function CalendarModal({
  type,
  onClose,
}) {
  useEffect(() => {

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };

  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >

      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label={
          type === "weekly"
            ? "ماتریس کامل هفتگی"
            : "تقویم کامل ماهانه"
        }
        className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-2xl bg-slate-50 p-3 shadow-2xl sm:p-5"
        onMouseDown={(event) => event.stopPropagation()}
      >

        {/* Modal Header */}
        <div className="mb-4 flex items-center justify-between">

          <h2 className="font-bold text-slate-800">
            {type === "weekly"
              ? "ماتریس کامل پیشرفت هفتگی"
              : "تقویم کامل پیشرفت ماهانه"}
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-lg bg-white p-2 text-slate-500 transition hover:bg-slate-100"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>

        </div>


        {/* Full view */}
        {type === "weekly" ? (
          <WeeklyHabitMatrix />
        ) : (
          <MonthlyHeatmap />
        )}

      </div>

    </div>
  );
}


/* =====================================
   Main component
===================================== */

export default function HabitCalendarSections({
  variant = "dashboard",
}) {
  const [openModal, setOpenModal] = useState(null);

  const isGoalsPage = variant === "goals";

  const compact = isGoalsPage;


  // Weekly API
  const weeklyQuery = useWeeklyMatrix();


  // Persian current month
  const [jalaliMonth] = useState(
    getCurrentJalaliMonth
  );


  // Calendar structure
  const monthData = useMemo(
    () =>
      getJalaliMonthData(
        jalaliMonth.year,
        jalaliMonth.month
      ),
    [jalaliMonth.year, jalaliMonth.month]
  );


  // Gregorian month range
  const firstMonth = monthData.firstGregorianMonth;
  const lastMonth = monthData.lastGregorianMonth;


  // Monthly API queries
  const firstMonthQuery = useMonthlyHeatmap(firstMonth);
  const secondMonthQuery = useMonthlyHeatmap(lastMonth);


  const monthlyLoading =
    firstMonthQuery.isLoading ||
    secondMonthQuery.isLoading;

  const monthlyError =
    firstMonthQuery.isError ||
    secondMonthQuery.isError;


  // Merge API data across Gregorian month boundaries.
  const monthlyDays = useMemo(() => {

    const records = [
      ...(firstMonthQuery.data?.days || []),

      ...(lastMonth !== firstMonth
        ? secondMonthQuery.data?.days || []
        : []),
    ];

    const recordMap = new Map(
      records.map((day) => [day.date, day])
    );

    return monthData.days.map((calendarDay) => ({
      ...recordMap.get(calendarDay.date),
      ...calendarDay,
    }));

  }, [
    monthData.days,
    firstMonthQuery.data,
    secondMonthQuery.data,
    firstMonth,
    lastMonth,
  ]);


  // Summary for the selected Jalali month.
  const monthlySummary = useMemo(() => {

    const evaluatedDays = monthlyDays.filter(
      (day) =>
        day.completion_rate != null &&
        !day.is_future
    );

    const average =
      evaluatedDays.length > 0
        ? evaluatedDays.reduce(
            (sum, day) =>
              sum + day.completion_rate,
            0
          ) / evaluatedDays.length
        : null;

    return {
      average_completion_rate:
        average == null
          ? null
          : Number(average.toFixed(2)),
    };

  }, [monthlyDays]);


  const previewGridClass = isGoalsPage
    ? "grid grid-cols-1 gap-4 md:grid-cols-2"
    : "flex flex-col gap-4";


  const previewCardClass = isGoalsPage
    ? "w-full max-w-[460px]"
    : "w-full";


  return (
    <section
      dir="rtl"
      className={previewGridClass}
    >

      {/* Weekly Preview */}
      <div className={previewCardClass}>

        {weeklyQuery.isLoading ? (

          <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-6">
            <div className="h-5 w-40 rounded bg-slate-100" />
            <div className="mt-5 h-24 rounded bg-slate-100" />
          </div>

        ) : weeklyQuery.isError ? (

          <div className="rounded-2xl border border-slate-100 bg-white p-5 text-sm text-red-600">

            <p>
              دریافت ماتریس هفتگی ناموفق بود.
            </p>

            <button
              type="button"
              onClick={() => weeklyQuery.refetch()}
              className="mt-3 rounded-lg bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700"
            >
              تلاش مجدد
            </button>

          </div>

        ) : (

          <WeeklyPreview
            data={weeklyQuery.data}
            onViewFull={() => setOpenModal("weekly")}
          />

        )}

      </div>


      {/* Monthly Preview */}
      <div className={previewCardClass}>

        {monthlyLoading ? (

          <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-6">

            <div className="h-5 w-40 rounded bg-slate-100" />

            <div className="mt-5 grid grid-cols-7 gap-1">
              {Array.from({ length: 35 }, (_, index) => (
                <div
                  key={index}
                  className="h-6 rounded-md bg-slate-100"
                />
              ))}
            </div>

          </div>

        ) : monthlyError ? (

          <div className="rounded-2xl border border-slate-100 bg-white p-5 text-sm text-red-600">

            <p>
              دریافت تقویم ماهانه ناموفق بود.
            </p>

            <button
              type="button"
              onClick={() => {
                firstMonthQuery.refetch();
                secondMonthQuery.refetch();
              }}
              className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700"
            >
              تلاش مجدد
            </button>

          </div>

        ) : (

          <MonthlyPreview
            month={{
              ...jalaliMonth,
              cells: monthData.cells,
            }}
            days={monthlyDays}
            summary={monthlySummary}
            compact={compact}
            onViewFull={() => setOpenModal("monthly")}
          />

        )}

      </div>


      {/* Full Modal */}
      {openModal && (
        <CalendarModal
          type={openModal}
          onClose={() => setOpenModal(null)}
        />
      )}

    </section>
  );
}
