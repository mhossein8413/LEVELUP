
import { useMemo, useState } from "react";

import { useHabitActivityHistory } from "../hooks/useGoalsData";


/* =========================================
   Constants
========================================= */

const PAGE_SIZE = 10;

const JALALI_MONTHS = [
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

const WEEK_DAYS = [
  "ش",
  "ی",
  "د",
  "س",
  "چ",
  "پ",
  "ج",
];

const ACTIVITY_STATUS = {
  completed: {
    label: "تکمیل‌شده",
    className: "bg-emerald-50 text-emerald-700",
  },
  in_progress: {
    label: "در حال انجام",
    className: "bg-blue-50 text-blue-700",
  },
  cancelled: {
    label: "لغوشده",
    className: "bg-slate-100 text-slate-600",
  },
};

const VERIFICATION_STATUS = {
  pending: {
    label: "در انتظار تأیید",
    className: "bg-amber-50 text-amber-700",
  },
  approved: {
    label: "تأییدشده",
    className: "bg-emerald-50 text-emerald-700",
  },
  rejected: {
    label: "ردشده",
    className: "bg-red-50 text-red-700",
  },
};

const OUTCOMES = {
  success: {
    label: "موفق",
    className: "bg-emerald-50 text-emerald-700",
  },
  partial: {
    label: "نسبی",
    className: "bg-blue-50 text-blue-700",
  },
  failure: {
    label: "ناموفق",
    className: "bg-red-50 text-red-700",
  },
  neutral: {
    label: "بدون ارزیابی",
    className: "bg-slate-100 text-slate-600",
  },
};

const SOURCES = {
  manual: "ثبت دستی",
  timer: "تایمر",
  imported: "واردشده",
};


/* =========================================
   Number Helpers
========================================= */

function formatNumber(value, maximumFractionDigits = 2) {
  return new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits,
  }).format(value ?? 0);
}


/* =========================================
   Jalali Date Helpers
========================================= */

function getJalaliParts(date) {
  const formatter = new Intl.DateTimeFormat(
    "en-US-u-ca-persian-nu-latn",
    {
      timeZone: "UTC",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }
  );

  const parts = formatter.formatToParts(date);

  return {
    year: Number(
      parts.find((part) => part.type === "year")?.value
    ),
    month: Number(
      parts.find((part) => part.type === "month")?.value
    ),
    day: Number(
      parts.find((part) => part.type === "day")?.value
    ),
  };
}


function getLocalTodayISO() {
  const now = new Date();

  const year = now.getFullYear();

  const month = String(now.getMonth() + 1).padStart(2, "0");

  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}


function isoToJalaliParts(isoDate) {
  if (!isoDate) return null;

  const [year, month, day] = isoDate
    .split("-")
    .map(Number);

  const date = new Date(
    Date.UTC(year, month - 1, day, 12)
  );

  return getJalaliParts(date);
}


function getJalaliMonthDates(year, month) {
  const result = [];

  const firstGregorianDate = new Date(
    Date.UTC(year + 621, 0, 1, 12)
  );

  for (let index = 0; index < 450; index += 1) {
    const currentDate = new Date(
      firstGregorianDate.getTime() +
      index * 24 * 60 * 60 * 1000
    );

    const parts = getJalaliParts(currentDate);

    if (
      parts.year === year &&
      parts.month === month
    ) {
      const gregorianYear = currentDate.getUTCFullYear();

      const gregorianMonth = String(
        currentDate.getUTCMonth() + 1
      ).padStart(2, "0");

      const gregorianDay = String(
        currentDate.getUTCDate()
      ).padStart(2, "0");

      result.push({
        day: parts.day,
        iso: `${gregorianYear}-${gregorianMonth}-${gregorianDay}`,
        weekday: (currentDate.getUTCDay() + 1) % 7,
      });
    }
  }

  return result;
}


function formatJalaliDate(isoDate) {
  if (!isoDate) return "تاریخ نامشخص";

  const [year, month, day] = isoDate
    .split("-")
    .map(Number);

  const date = new Date(
    Date.UTC(year, month - 1, day, 12)
  );

  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}


function getCurrentJalaliMonth() {
  const now = new Date();

  const localDate = new Date(
    Date.UTC(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      12
    )
  );

  const { year, month } = getJalaliParts(localDate);

  return { year, month };
}


/* =========================================
   Activity Date & Time Formatters
========================================= */

// Format the actual creation timestamp.
// Date and time are shown in the browser's local timezone.

function formatCreatedAt(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const dateText = new Intl.DateTimeFormat(
    "fa-IR-u-ca-persian",
    {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).format(date);

  const timeText = new Intl.DateTimeFormat(
    "fa-IR",
    {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }
  ).format(date);

  return {
    date: dateText,
    time: timeText,
  };
}


// Format activity start/end time.

function formatActivityTime(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}


// Format activity duration.

function formatDuration(seconds) {
  if (seconds == null) return null;

  const totalSeconds = Math.max(0, Number(seconds));

  const hours = Math.floor(totalSeconds / 3600);

  const minutes = Math.floor(
    (totalSeconds % 3600) / 60
  );

  const remainingSeconds = Math.floor(totalSeconds % 60);

  if (hours > 0) {
    return `${formatNumber(hours, 0)} ساعت و ${formatNumber(minutes, 0)} دقیقه`;
  }

  if (minutes > 0) {
    return `${formatNumber(minutes, 0)} دقیقه`;
  }

  return `${formatNumber(remainingSeconds, 0)} ثانیه`;
}


function getBadge(status, fallback = "نامشخص") {
  if (!status) {
    return {
      label: fallback,
      className: "bg-slate-100 text-slate-500",
    };
  }

  return status;
}


/* =========================================
   Jalali Date Picker
========================================= */

function JalaliDatePicker({
  label,
  value,
  onChange,
  placeholder = "انتخاب تاریخ",
}) {
  const selectedParts = isoToJalaliParts(value);

  const currentMonth = getCurrentJalaliMonth();

  const [isOpen, setIsOpen] = useState(false);

  const [visibleMonth, setVisibleMonth] = useState(
    selectedParts
      ? {
          year: selectedParts.year,
          month: selectedParts.month,
        }
      : currentMonth
  );


  const monthDates = useMemo(
    () =>
      getJalaliMonthDates(
        visibleMonth.year,
        visibleMonth.month
      ),
    [visibleMonth.year, visibleMonth.month]
  );


  const calendarCells = useMemo(() => {
    const firstWeekday =
      monthDates[0]?.weekday ?? 0;

    return [
      ...Array(firstWeekday).fill(null),
      ...monthDates,
    ];
  }, [monthDates]);


  const changeMonth = (direction) => {
    setVisibleMonth((current) => {
      let month = current.month + direction;

      let year = current.year;

      if (month < 1) {
        month = 12;
        year -= 1;
      }

      if (month > 12) {
        month = 1;
        year += 1;
      }

      return { year, month };
    });
  };


  const handleSelectDate = (date) => {
    onChange(date.iso);
    setIsOpen(false);
  };


  const handleClear = () => {
    onChange("");
    setIsOpen(false);
  };


  return (
    <div className="relative min-w-0">

      <label className="mb-2 block text-xs font-semibold text-slate-500">
        {label}
      </label>


      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-right text-sm transition hover:border-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-100"
      >

        <span className={value ? "text-slate-800" : "text-slate-400"}>
          {value
            ? formatJalaliDate(value)
            : placeholder}
        </span>

        <span className="material-symbols-outlined text-lg text-indigo-600">
          calendar_month
        </span>

      </button>


      {isOpen && (

        <div className="absolute right-0 top-full z-30 mt-2 w-[min(320px,calc(100vw-48px))] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">

          {/* Calendar Header */}

          <div className="mb-4 flex items-center justify-between">

            <button
              type="button"
              onClick={() => changeMonth(-1)}
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100"
              aria-label="ماه قبل"
            >
              <span className="material-symbols-outlined">
                chevron_right
              </span>
            </button>


            <div className="text-center">

              <p className="font-bold text-slate-800">
                {JALALI_MONTHS[visibleMonth.month - 1]}
              </p>

              <p className="mt-1 text-xs text-slate-400">
                {formatNumber(visibleMonth.year, 0)}
              </p>

            </div>


            <button
              type="button"
              onClick={() => changeMonth(1)}
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100"
              aria-label="ماه بعد"
            >
              <span className="material-symbols-outlined">
                chevron_left
              </span>
            </button>

          </div>


          {/* Weekday Headers */}

          <div className="mb-2 grid grid-cols-7 gap-1">

            {WEEK_DAYS.map((day, index) => (

              <div
                key={index}
                className="py-2 text-center text-xs font-semibold text-slate-400"
              >
                {day}
              </div>

            ))}

          </div>


          {/* Days */}

          <div className="grid grid-cols-7 gap-1">

            {calendarCells.map((date, index) => {

              if (!date) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="h-9"
                  />
                );
              }


              const isSelected = date.iso === value;

              const isToday = date.iso === getLocalTodayISO();


              return (

                <button
                  key={date.iso}
                  type="button"
                  onClick={() => handleSelectDate(date)}
                  className={`flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition ${
                    isSelected
                      ? "bg-indigo-600 text-white"
                      : isToday
                        ? "border border-indigo-300 bg-indigo-50 text-indigo-700"
                        : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {formatNumber(date.day, 0)}
                </button>

              );

            })}

          </div>


          {/* Footer */}

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">

            <button
              type="button"
              onClick={handleClear}
              className="text-xs font-semibold text-red-500 transition hover:text-red-700"
            >
              پاک کردن
            </button>


            <button
              type="button"
              onClick={() => {
                setVisibleMonth(currentMonth);
              }}
              className="text-xs font-semibold text-indigo-600 transition hover:text-indigo-800"
            >
              ماه جاری
            </button>

          </div>

        </div>

      )}

    </div>
  );
}


/* =========================================
   Activity History Card
========================================= */

function ActivityHistoryCard({ activity }) {
  const activityStatus = getBadge(
    ACTIVITY_STATUS[activity.status]
  );

  const verificationStatus = getBadge(
    VERIFICATION_STATUS[activity.verification_status]
  );

  const outcome = getBadge(
    OUTCOMES[activity.outcome]
  );


  const createdAt = formatCreatedAt(activity.created_at);


  const timeLabel = [
    formatActivityTime(activity.start_at),
    formatActivityTime(activity.end_at),
  ]
    .filter(Boolean)
    .join(" تا ");


  let valueLabel = null;

  if (activity.duration_seconds != null) {
    valueLabel = formatDuration(activity.duration_seconds);
  } else if (activity.quantity != null) {
    valueLabel = `${formatNumber(activity.quantity)} ${activity.unit || ""}`.trim();
  }


  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-indigo-200 hover:shadow-sm">

      {/* Header */}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">

        <div className="min-w-0">

          <h3 className="break-words font-bold text-slate-800">
            {activity.title}
          </h3>


          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">

            <span className="flex items-center gap-1">

              <span className="material-symbols-outlined text-sm">
                calendar_today
              </span>

              {formatJalaliDate(activity.local_date)}

            </span>


            {timeLabel && (

              <span className="flex items-center gap-1">

                <span className="material-symbols-outlined text-sm">
                  schedule
                </span>

                ساعت فعالیت: {timeLabel}

              </span>

            )}

          </div>

        </div>


        {valueLabel && (

          <div className="shrink-0 rounded-xl bg-indigo-50 px-3 py-2 text-sm font-bold text-indigo-700">
            {valueLabel}
          </div>

        )}

      </div>


      {/* Created At */}

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-3">

        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600">

          <span className="material-symbols-outlined text-xl">
            history
          </span>

        </div>


        <div className="min-w-0">

          <p className="text-xs font-semibold text-slate-500">
            زمان ثبت در سیستم
          </p>


          {createdAt ? (

            <p className="mt-1 text-sm font-bold text-indigo-700">
              {createdAt.date}
              <span className="mx-2 text-indigo-300">|</span>
              ساعت {createdAt.time}
            </p>

          ) : (

            <p className="mt-1 text-xs text-slate-400">
              زمان ثبت در پاسخ سرویس موجود نیست.
            </p>

          )}

        </div>

      </div>


      {/* Activity Type */}

      {activity.activity_type?.name && (

        <div className="mt-3 text-xs text-slate-500">
          نوع فعالیت: {activity.activity_type.name}
        </div>

      )}


      {/* Badges */}

      <div className="mt-4 flex flex-wrap gap-2">

        <span className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${activityStatus.className}`}>
          {activityStatus.label}
        </span>


        <span className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${verificationStatus.className}`}>
          {verificationStatus.label}
        </span>


        <span className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${outcome.className}`}>
          نتیجه: {outcome.label}
        </span>


        {activity.source && (

          <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
            {SOURCES[activity.source] || activity.source}
          </span>

        )}

      </div>


      {/* Note */}

      {activity.note && (

        <div className="mt-4 rounded-xl bg-slate-50 p-3">

          <p className="mb-1 text-xs font-semibold text-slate-500">
            یادداشت
          </p>

          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
            {activity.note}
          </p>

        </div>

      )}

    </article>
  );
}


/* =========================================
   Activity History Modal
========================================= */

export default function HabitActivityHistoryModal({
  habit,
  onClose,
}) {
  const [draftFilters, setDraftFilters] = useState({
    date_from: "",
    date_to: "",
    status: "",
    verification_status: "",
  });

  const [appliedFilters, setAppliedFilters] = useState({});

  const [page, setPage] = useState(1);

  const [filterError, setFilterError] = useState("");


  const queryParams = useMemo(() => {
    const params = {
      page,
      page_size: PAGE_SIZE,
    };

    Object.entries(appliedFilters).forEach(([key, value]) => {
      if (value) {
        params[key] = value;
      }
    });

    return params;
  }, [page, appliedFilters]);


  const historyQuery = useHabitActivityHistory(
    habit?.id,
    queryParams
  );


  const history = historyQuery.data;

  const activities = history?.activities || [];

  const pagination = history?.pagination || {};

  const totalCount = pagination.count ?? 0;

  const totalPages = pagination.total_pages ?? 0;


  /* =========================================
     Filter Actions
  ========================================= */

  const handleFilterChange = (field, value) => {
    setDraftFilters((current) => ({
      ...current,
      [field]: value,
    }));

    setFilterError("");
  };


  const handleApplyFilters = (event) => {
    event.preventDefault();

    if (
      draftFilters.date_from &&
      draftFilters.date_to &&
      draftFilters.date_from > draftFilters.date_to
    ) {
      setFilterError(
        "تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد."
      );

      return;
    }

    setPage(1);

    setAppliedFilters({ ...draftFilters });

    setFilterError("");
  };


  const handleResetFilters = () => {
    const emptyFilters = {
      date_from: "",
      date_to: "",
      status: "",
      verification_status: "",
    };

    setDraftFilters(emptyFilters);

    setAppliedFilters({});

    setPage(1);

    setFilterError("");
  };


  /* =========================================
     Pagination
========================================= */

  const goToPreviousPage = () => {
    if (pagination.previous_page) {
      setPage(
        typeof pagination.previous_page === "number"
          ? pagination.previous_page
          : Math.max(1, page - 1)
      );
    }
  };


  const goToNextPage = () => {
    if (pagination.next_page) {
      setPage(
        typeof pagination.next_page === "number"
          ? pagination.next_page
          : page + 1
      );
    }
  };


  /* =========================================
     Render
========================================= */

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-history-title"
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-slate-50 shadow-2xl"
      >

        {/* Header */}

        <div className="flex items-center justify-between border-b border-slate-100 bg-white p-5 sm:p-6">

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">

              <span className="material-symbols-outlined text-2xl">
                history
              </span>

            </div>


            <div>

              <h2
                id="activity-history-title"
                className="text-lg font-extrabold text-slate-800"
              >
                تاریخچه فعالیت‌ها
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {habit?.title}
              </p>

            </div>

          </div>


          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>

        </div>


        {/* Content */}

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">

          {/* Filters */}

          <form
            onSubmit={handleApplyFilters}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
          >

            <div className="flex items-center gap-2">

              <span className="material-symbols-outlined text-lg text-indigo-600">
                filter_list
              </span>

              <h3 className="font-bold text-slate-800">
                فیلتر تاریخچه
              </h3>

            </div>


            {/* Date range */}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

              <JalaliDatePicker
                label="از تاریخ"
                value={draftFilters.date_from}
                onChange={(value) =>
                  handleFilterChange("date_from", value)
                }
              />


              <JalaliDatePicker
                label="تا تاریخ"
                value={draftFilters.date_to}
                onChange={(value) =>
                  handleFilterChange("date_to", value)
                }
              />

            </div>


            {/* Status filters */}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

              <div>

                <label
                  htmlFor="history-activity-status"
                  className="mb-2 block text-xs font-semibold text-slate-500"
                >
                  وضعیت فعالیت
                </label>

                <select
                  id="history-activity-status"
                  value={draftFilters.status}
                  onChange={(event) =>
                    handleFilterChange("status", event.target.value)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                >

                  <option value="">
                    همه وضعیت‌ها
                  </option>

                  <option value="completed">
                    تکمیل‌شده
                  </option>

                  <option value="in_progress">
                    در حال انجام
                  </option>

                  <option value="cancelled">
                    لغوشده
                  </option>

                </select>

              </div>


              <div>

                <label
                  htmlFor="history-verification-status"
                  className="mb-2 block text-xs font-semibold text-slate-500"
                >
                  وضعیت تأیید
                </label>

                <select
                  id="history-verification-status"
                  value={draftFilters.verification_status}
                  onChange={(event) =>
                    handleFilterChange(
                      "verification_status",
                      event.target.value
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                >

                  <option value="">
                    همه وضعیت‌ها
                  </option>

                  <option value="pending">
                    در انتظار تأیید
                  </option>

                  <option value="approved">
                    تأییدشده
                  </option>

                  <option value="rejected">
                    ردشده
                  </option>

                </select>

              </div>

            </div>


            {/* Filter error */}

            {filterError && (

              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600"
              >
                {filterError}
              </div>

            )}


            {/* Filter actions */}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">

              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                پاک کردن فیلترها
              </button>


              <button
                type="submit"
                className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-700"
              >

                <span className="material-symbols-outlined text-base">
                  search
                </span>

                اعمال فیلتر

              </button>

            </div>

          </form>


          {/* History list header */}

          <div className="flex items-center justify-between gap-3">

            <div>

              <h3 className="font-bold text-slate-800">
                سوابق ثبت‌شده
              </h3>

              {!historyQuery.isLoading &&
                !historyQuery.isError && (

                  <p className="mt-1 text-xs text-slate-400">
                    {formatNumber(totalCount, 0)} فعالیت
                  </p>

                )}

            </div>

            <button
              type="button"
              onClick={() => historyQuery.refetch()}
              disabled={historyQuery.isFetching}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 disabled:opacity-50"
            >

              <span className={`material-symbols-outlined text-base ${
                historyQuery.isFetching ? "animate-spin" : ""
              }`}>
                refresh
              </span>

              بروزرسانی

            </button>

          </div>


          {/* Loading */}

          {historyQuery.isLoading && (

            <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-100 bg-white">

              <span className="material-symbols-outlined animate-spin text-4xl text-indigo-600">
                progress_activity
              </span>

              <p className="text-sm text-slate-500">
                در حال دریافت تاریخچه...
              </p>

            </div>

          )}


          {/* Error */}

          {historyQuery.isError && (

            <div className="rounded-2xl border border-red-100 bg-red-50 p-5 text-center">

              <span className="material-symbols-outlined text-3xl text-red-500">
                error
              </span>

              <p className="mt-2 text-sm text-red-600">
                {historyQuery.error?.message ||
                  "دریافت تاریخچه فعالیت‌ها ناموفق بود."}
              </p>

              <button
                type="button"
                onClick={() => historyQuery.refetch()}
                className="mt-4 rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white transition hover:bg-red-700"
              >
                تلاش مجدد
              </button>

            </div>

          )}


          {/* Empty state */}

          {!historyQuery.isLoading &&
            !historyQuery.isError &&
            activities.length === 0 && (

              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">

                <span className="material-symbols-outlined text-5xl text-slate-300">
                  event_busy
                </span>

                <h3 className="mt-3 font-bold text-slate-700">
                  فعالیتی پیدا نشد
                </h3>

                <p className="mt-2 text-sm text-slate-400">
                  برای این عادت در فیلترهای انتخاب‌شده سابقه‌ای وجود ندارد.
                </p>

              </div>

            )}


          {/* Activities */}

          {!historyQuery.isLoading &&
            !historyQuery.isError &&
            activities.length > 0 && (

              <div className="space-y-3">

                {activities.map((activity) => (

                  <ActivityHistoryCard
                    key={activity.id}
                    activity={activity}
                  />

                ))}

              </div>

            )}


          {/* Pagination */}

          {!historyQuery.isLoading &&
            !historyQuery.isError &&
            totalPages > 1 && (

              <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">

                <p className="text-xs text-slate-500">
                  صفحه{" "}

                  {formatNumber(pagination.page ?? page, 0)}

                  {" "}از{" "}

                  {formatNumber(totalPages, 0)}

                </p>


                <div className="flex items-center gap-2">

                  <button
                    type="button"
                    onClick={goToPreviousPage}
                    disabled={!pagination.previous_page}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >

                    <span className="material-symbols-outlined text-base">
                      chevron_right
                    </span>

                    قبلی

                  </button>


                  <button
                    type="button"
                    onClick={goToNextPage}
                    disabled={!pagination.next_page}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >

                    بعدی

                    <span className="material-symbols-outlined text-base">
                      chevron_left
                    </span>

                  </button>

                </div>

              </div>

            )}

        </div>


        {/* Footer */}

        <div className="flex justify-end border-t border-slate-100 bg-white p-5">

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-6 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            بستن
          </button>

        </div>

      </div>

    </div>
  );
}