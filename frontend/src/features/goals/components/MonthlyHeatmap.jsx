
import { useMemo, useState } from "react";

import { useMonthlyHeatmap } from "../hooks/useGoalsData";


/* =====================================
   Persian Calendar Helpers
===================================== */

const PERSIAN_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

const PERSIAN_WEEKDAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
];

const numberFormatter = new Intl.NumberFormat("fa-IR");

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
  // Use browser's local date for the initial visible month.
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
    if (["year", "month", "day"].includes(part.type)) {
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

function getJalaliMonthDays(year, month) {
  /*
   * A Jalali year starts around March 20/21.
   * Scanning 450 Gregorian days covers the selected
   * Jalali year, including its final month.
   */

  const startTimestamp = Date.UTC(year + 621, 0, 1);
  const oneDay = 24 * 60 * 60 * 1000;

  const days = [];

  for (let offset = 0; offset < 450; offset++) {
    const date = new Date(
      startTimestamp + offset * oneDay
    );

    const parts = getJalaliParts(date);

    if (parts.year === year && parts.month === month) {
      days.push({
        jalaliDay: parts.day,
        isoDate: toISODate(date),
        weekday: (date.getUTCDay() + 1) % 7,
      });
    }
  }

  const firstDay = days[0];

  if (!firstDay) {
    return {
      days: [],
      cells: [],
      firstGregorianMonth: null,
      lastGregorianMonth: null,
    };
  }

  const lastDay = days[days.length - 1];

  const firstOffset = firstDay.weekday;

  const cells = [
    ...Array(firstOffset).fill(null),
    ...days,
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return {
    days,
    cells,

    firstGregorianMonth: firstDay.isoDate.slice(0, 7),
    lastGregorianMonth: lastDay.isoDate.slice(0, 7),
  };
}

function changeJalaliMonth(current, direction) {
  let year = current.year;
  let month = current.month + direction;

  if (month > 12) {
    month = 1;
    year += 1;
  }

  if (month < 1) {
    month = 12;
    year -= 1;
  }

  return { year, month };
}

function getMonthTitle(year, month) {
  return `${PERSIAN_MONTHS[month - 1]} ${numberFormatter.format(year)}`;
}

function getJalaliDateLabel(isoDate) {
  if (!isoDate) return "";

  const date = new Date(`${isoDate}T12:00:00Z`);

  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}


/* =====================================
   Heatmap Styles
===================================== */

const INTENSITY_STYLES = {
  full: "bg-emerald-600 text-white border-emerald-600",

  high: "bg-emerald-400 text-emerald-950 border-emerald-400",

  medium: "bg-emerald-200 text-emerald-900 border-emerald-200",

  low: "bg-amber-100 text-amber-800 border-amber-200",

  none: "bg-rose-100 text-rose-700 border-rose-200",

  upcoming: "bg-indigo-50 text-indigo-500 border-indigo-100",

  not_applicable: "bg-slate-50 text-slate-300 border-slate-100",
};

const INTENSITY_LABELS = {
  full: "تحقق کامل",
  high: "پیشرفت زیاد",
  medium: "پیشرفت متوسط",
  low: "پیشرفت کم",
  none: "بدون پیشرفت",
  upcoming: "روز آینده",
  not_applicable: "بدون عادت قابل ارزیابی",
};


/* =====================================
   Heatmap Day Button
===================================== */

function HeatmapDay({
  day,
  selected,
  onClick,
}) {
  if (!day) {
    return <div className="aspect-square" />;
  }

  const intensity =
    day.intensity || "not_applicable";

  const style =
    INTENSITY_STYLES[intensity] ||
    INTENSITY_STYLES.not_applicable;

  const label =
    INTENSITY_LABELS[intensity] ||
    INTENSITY_LABELS.not_applicable;

  const rate =
    day.completion_rate != null
      ? `${numberFormatter.format(day.completion_rate)}٪`
      : label;

  return (
    <button
      type="button"
      onClick={() => onClick(day)}
      aria-label={`${getJalaliDateLabel(day.date)}، ${label}`}
      aria-pressed={selected}
      title={`${getJalaliDateLabel(day.date)} - ${rate}`}
      className={`relative flex aspect-square min-h-0 flex-col items-center justify-center rounded-xl border text-sm font-semibold transition-all hover:scale-105 hover:shadow-sm ${style} ${
        selected
          ? "ring-2 ring-indigo-600 ring-offset-2"
          : ""
      }`}
    >
      <span>
        {numberFormatter.format(day.jalaliDay)}
      </span>

      {day.is_today && (
        <span className="absolute bottom-1 h-1 w-1 rounded-full bg-current" />
      )}
    </button>
  );
}


/* =====================================
   Monthly Heatmap Component
===================================== */

export default function MonthlyHeatmap() {

  const [visibleMonth, setVisibleMonth] = useState(
    getCurrentJalaliMonth
  );

  const [selectedDate, setSelectedDate] = useState(null);


  // Build current Jalali month.
  const calendar = useMemo(
    () =>
      getJalaliMonthDays(
        visibleMonth.year,
        visibleMonth.month
      ),
    [visibleMonth.year, visibleMonth.month]
  );


  // Gregorian month keys required by the backend.
  const firstGregorianMonth =
    calendar.firstGregorianMonth;

  const lastGregorianMonth =
    calendar.lastGregorianMonth ||
    firstGregorianMonth;


  /*
   * Some Jalali months cross two Gregorian months.
   * Both queries are called unconditionally.
   * React Query deduplicates identical query keys
   * when both months are the same.
   */

  const firstQuery = useMonthlyHeatmap(
    firstGregorianMonth
  );

  const secondQuery = useMonthlyHeatmap(
    lastGregorianMonth
  );


  const isLoading =
    firstQuery.isLoading ||
    secondQuery.isLoading;

  const isError =
    firstQuery.isError ||
    secondQuery.isError;

  const queryError =
    firstQuery.error || secondQuery.error;


  // Merge daily results from both Gregorian responses.
  const days = useMemo(() => {
    const apiDays = [
      ...(firstQuery.data?.days || []),

      ...(lastGregorianMonth !== firstGregorianMonth
        ? secondQuery.data?.days || []
        : []),
    ];

    const dayMap = new Map(
      apiDays.map((day) => [day.date, day])
    );

    return calendar.days.map((calendarDay) => ({
      ...dayMap.get(calendarDay.isoDate),

      date: calendarDay.isoDate,

      jalaliDay: calendarDay.jalaliDay,

      weekday: calendarDay.weekday,
    }));
  }, [
    calendar.days,
    firstQuery.data,
    secondQuery.data,
    firstGregorianMonth,
    lastGregorianMonth,
  ]);


  // Recalculate monthly summary using the actual Jalali month.
  const summary = useMemo(() => {
    const evaluatedDays = days.filter(
      (day) =>
        day.completion_rate != null &&
        !day.is_future
    );

    const averageRate =
      evaluatedDays.length > 0
        ? evaluatedDays.reduce(
            (sum, day) => sum + day.completion_rate,
            0
          ) / evaluatedDays.length
        : null;

    return {
      average_completion_rate:
        averageRate == null
          ? null
          : Number(averageRate.toFixed(2)),

      evaluated_days_count: evaluatedDays.length,

      perfect_days_count: evaluatedDays.filter(
        (day) => day.intensity === "full"
      ).length,

      zero_completion_days_count: evaluatedDays.filter(
        (day) => day.intensity === "none"
      ).length,

      scheduled_habit_days: days.reduce(
        (sum, day) =>
          sum + (day.scheduled_habits_count || 0),
        0
      ),

      evaluated_habit_days: days.reduce(
        (sum, day) =>
          sum + (day.evaluated_habits_count || 0),
        0
      ),

      completed_habit_days: days.reduce(
        (sum, day) =>
          sum + (day.completed_habits_count || 0),
        0
      ),
    };
  }, [days]);


  const selectedDay = days.find(
    (day) => day.date === selectedDate
  );


  const navigateMonth = (direction) => {
    setVisibleMonth((previous) =>
      changeJalaliMonth(previous, direction)
    );

    setSelectedDate(null);
  };


  const goToCurrentMonth = () => {
    setVisibleMonth(getCurrentJalaliMonth());
    setSelectedDate(null);
  };


  const averageLabel =
    summary.average_completion_rate != null
      ? `${numberFormatter.format(
          summary.average_completion_rate
        )}٪`
      : "—";


  /* Loading */
  if (isLoading) {
    return (
      <section
        dir="rtl"
        className="rounded-2xl border border-slate-100 bg-white p-8 text-center shadow-sm"
      >
        <span className="material-symbols-outlined animate-spin text-4xl text-indigo-600">
          progress_activity
        </span>

        <p className="mt-3 text-sm text-slate-500">
          در حال دریافت تقویم پیشرفت ماهانه...
        </p>
      </section>
    );
  }


  /* Error */
  if (isError) {
    return (
      <section
        dir="rtl"
        className="rounded-2xl border border-red-100 bg-white p-6 text-center shadow-sm"
      >
        <span className="material-symbols-outlined text-3xl text-red-500">
          error
        </span>

        <p className="mt-3 text-sm text-red-600">
          {queryError?.response?.data?.message ||
            queryError?.message ||
            "دریافت تقویم ماهانه ناموفق بود."}
        </p>

        <button
          type="button"
          onClick={() => {
            firstQuery.refetch();
            secondQuery.refetch();
          }}
          className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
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
              calendar_month
            </span>

            <h2 className="text-lg font-bold text-slate-800">
              تقویم پیشرفت ماهانه
            </h2>

          </div>

          <p className="mt-2 text-xs text-slate-400">
            میزان پایبندی به عادت‌ها در هر روز از ماه
          </p>

        </div>


        {/* Month Navigation */}
        <div className="flex items-center justify-between gap-2 sm:justify-start">

          <button
            type="button"
            onClick={() => navigateMonth(-1)}
            aria-label="ماه قبل"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
          >
            <span className="material-symbols-outlined">
              chevron_right
            </span>
          </button>

          <div className="min-w-[135px] text-center">

            <p className="font-bold text-slate-800">
              {getMonthTitle(
                visibleMonth.year,
                visibleMonth.month
              )}
            </p>

          </div>

          <button
            type="button"
            onClick={() => navigateMonth(1)}
            aria-label="ماه بعد"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
          >
            <span className="material-symbols-outlined">
              chevron_left
            </span>
          </button>

          <button
            type="button"
            onClick={goToCurrentMonth}
            className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
          >
            ماه جاری
          </button>

        </div>

      </div>


      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 border-b border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-4">

        <div className="rounded-xl bg-white p-3">
          <p className="text-xs text-slate-400">
            میانگین پیشرفت
          </p>

          <p className="mt-2 text-xl font-extrabold text-indigo-700">
            {averageLabel}
          </p>
        </div>

        <div className="rounded-xl bg-white p-3">
          <p className="text-xs text-slate-400">
            روزهای کامل
          </p>

          <p className="mt-2 text-xl font-extrabold text-emerald-700">
            {numberFormatter.format(
              summary.perfect_days_count
            )}
          </p>
        </div>

        <div className="rounded-xl bg-white p-3">
          <p className="text-xs text-slate-400">
            روزهای ارزیابی‌شده
          </p>

          <p className="mt-2 text-xl font-extrabold text-slate-800">
            {numberFormatter.format(
              summary.evaluated_days_count
            )}
          </p>
        </div>

        <div className="rounded-xl bg-white p-3">
          <p className="text-xs text-slate-400">
            روزهای بدون پیشرفت
          </p>

          <p className="mt-2 text-xl font-extrabold text-rose-600">
            {numberFormatter.format(
              summary.zero_completion_days_count
            )}
          </p>
        </div>

      </div>


      {/* Calendar */}
      <div className="p-4 sm:p-6">

        <div className="mb-3 grid grid-cols-7 gap-2">

          {PERSIAN_WEEKDAYS.map((weekday) => (
            <div
              key={weekday}
              className="py-2 text-center text-xs font-bold text-slate-400"
            >
              {weekday}
            </div>
          ))}

        </div>


        <div className="grid grid-cols-7 gap-2">

          {calendar.cells.map((cell, index) => {

            if (!cell) {
              return (
                <div
                  key={`empty-${index}`}
                  className="aspect-square"
                />
              );
            }

            const day = days.find(
              (item) => item.date === cell.isoDate
            );

            return (
              <HeatmapDay
                key={cell.isoDate}
                day={day}
                selected={selectedDate === cell.isoDate}
                onClick={(selected) =>
                  setSelectedDate(selected.date)
                }
              />
            );
          })}

        </div>

      </div>


      {/* Legend */}
      <div className="flex flex-wrap gap-x-5 gap-y-3 border-t border-slate-100 px-5 py-4">

        {[
          "full",
          "high",
          "medium",
          "low",
          "none",
          "upcoming",
          "not_applicable",
        ].map((intensity) => (

          <div
            key={intensity}
            className="flex items-center gap-2"
          >

            <span
              className={`h-4 w-4 rounded-md border ${
                INTENSITY_STYLES[intensity]
              }`}
            />

            <span className="text-xs text-slate-500">
              {INTENSITY_LABELS[intensity]}
            </span>

          </div>

        ))}

      </div>


      {/* Selected Day Details */}
      {selectedDay && (

        <div className="border-t border-slate-100 bg-indigo-50/40 p-5">

          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">

            <div>

              <h3 className="font-bold text-slate-800">
                جزئیات {getJalaliDateLabel(selectedDay.date)}
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                {selectedDay.intensity
                  ? INTENSITY_LABELS[selectedDay.intensity]
                  : "اطلاعاتی برای این روز وجود ندارد"}
              </p>

            </div>

            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              aria-label="بستن جزئیات روز"
              className="self-start rounded-lg p-2 text-slate-400 hover:bg-white sm:self-auto"
            >
              <span className="material-symbols-outlined">
                close
              </span>
            </button>

          </div>


          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">

            <div className="rounded-xl bg-white p-3">

              <p className="text-xs text-slate-400">
                درصد پیشرفت
              </p>

              <p className="mt-2 font-bold text-indigo-700">
                {selectedDay.completion_rate != null
                  ? `${numberFormatter.format(
                      selectedDay.completion_rate
                    )}٪`
                  : "—"}
              </p>

            </div>


            <div className="rounded-xl bg-white p-3">

              <p className="text-xs text-slate-400">
                عادت‌های برنامه‌ریزی‌شده
              </p>

              <p className="mt-2 font-bold text-slate-800">
                {numberFormatter.format(
                  selectedDay.scheduled_habits_count ?? 0
                )}
              </p>

            </div>


            <div className="rounded-xl bg-white p-3">

              <p className="text-xs text-slate-400">
                عادت‌های ارزیابی‌شده
              </p>

              <p className="mt-2 font-bold text-slate-800">
                {numberFormatter.format(
                  selectedDay.evaluated_habits_count ?? 0
                )}
              </p>

            </div>


            <div className="rounded-xl bg-white p-3">

              <p className="text-xs text-slate-400">
                عادت‌های تکمیل‌شده
              </p>

              <p className="mt-2 font-bold text-emerald-700">
                {numberFormatter.format(
                  selectedDay.completed_habits_count ?? 0
                )}
              </p>

            </div>

          </div>

        </div>

      )}

    </section>
  );
}
