
import { useEffect, useMemo, useState } from "react";

import { useActivityTypes } from "../hooks/useGoalsData";
import { useGoalMutations } from "../hooks/useGoalMutations";


/* =====================================
   Constants
===================================== */

const PERIODS = [
  { key: "daily", label: "روزانه" },
  { key: "weekly", label: "هفتگی" },
  { key: "monthly", label: "ماهانه" },
];

const TRACKING_MODE_LABELS = {
  duration: "زمان‌محور",
  count: "تعدادی",
  quantity: "تعدادی",
  boolean: "انجام / عدم انجام",
};

const GOAL_DIRECTIONS = [
  { value: "increase", label: "افزایش" },
  { value: "decrease", label: "کاهش" },
  { value: "avoid", label: "پرهیز" },
  { value: "maintain", label: "حفظ وضعیت" },
];

const VISIBILITIES = [
  { value: "private", label: "خصوصی" },
  { value: "friends", label: "دوستان" },
  { value: "public", label: "عمومی" },
];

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
  "ش",
  "ی",
  "د",
  "س",
  "چ",
  "پ",
  "ج",
];

const persianNumber = new Intl.NumberFormat("fa-IR");

const persianCalendarFormatter = new Intl.DateTimeFormat(
  "en-US-u-ca-persian-nu-latn",
  {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  }
);

const persianDisplayFormatter = new Intl.DateTimeFormat(
  "fa-IR-u-ca-persian",
  {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "UTC",
  }
);


/* =====================================
   Date Helpers
   Backend format: YYYY-MM-DD
   UI format: Jalali
===================================== */

function getLocalDate() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseISODate(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    throw new Error("تاریخ میلادی معتبر نیست.");
  }

  const [year, month, day] = isoDate.split("-").map(Number);

  return new Date(
    Date.UTC(year, month - 1, day)
  );
}

function toISODate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getJalaliParts(date) {
  const parts = persianCalendarFormatter.formatToParts(date);

  const result = {};

  for (const part of parts) {
    if (
      part.type === "year" ||
      part.type === "month" ||
      part.type === "day"
    ) {
      result[part.type] = Number(part.value);
    }
  }

  return {
    year: result.year,
    month: result.month,
    day: result.day,
  };
}

function getJalaliPartsFromISO(isoDate) {
  return getJalaliParts(parseISODate(isoDate));
}

function jalaliToGregorianISO(jalaliYear, jalaliMonth, jalaliDay) {
  /*
   * Search the Gregorian dates around the Jalali year.
   * Intl Persian calendar supplies the authoritative conversion.
   */

  const startTimestamp = Date.UTC(
    jalaliYear + 621,
    2,
    15
  );

  const oneDay = 24 * 60 * 60 * 1000;

  for (let offset = 0; offset < 370; offset++) {
    const candidate = new Date(
      startTimestamp + offset * oneDay
    );

    const parts = getJalaliParts(candidate);

    if (
      parts.year === jalaliYear &&
      parts.month === jalaliMonth &&
      parts.day === jalaliDay
    ) {
      return toISODate(candidate);
    }
  }

  throw new Error("تبدیل تاریخ شمسی انجام نشد.");
}

function formatJalaliDate(isoDate) {
  if (!isoDate) return "";

  try {
    return persianDisplayFormatter.format(
      parseISODate(isoDate)
    );
  } catch {
    return "";
  }
}

function getJalaliMonthInfo(year, month) {
  const firstDayISO = jalaliToGregorianISO(
    year,
    month,
    1
  );

  const firstDate = parseISODate(firstDayISO);

  // Saturday is the first weekday in the UI.
  const leadingEmptyDays = (
    firstDate.getUTCDay() + 1
  ) % 7;

  const days = [];

  for (let offset = 0; offset < 31; offset++) {
    const date = new Date(
      firstDate.getTime() +
      offset * 24 * 60 * 60 * 1000
    );

    const parts = getJalaliParts(date);

    if (
      parts.year !== year ||
      parts.month !== month
    ) {
      break;
    }

    days.push({
      day: parts.day,
      isoDate: toISODate(date),
    });
  }

  const cells = [
    ...Array(leadingEmptyDays).fill(null),
    ...days,
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return {
    days,
    cells,
  };
}

function changeJalaliMonth(current, direction) {
  let month = current.month + direction;
  let year = current.year;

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

function getJalaliMonthTitle(year, month) {
  return `${PERSIAN_MONTHS[month - 1]} ${persianNumber.format(year)}`;
}


/* =====================================
   Goal Helpers
===================================== */

function normalizeGoals(goals) {
  if (Array.isArray(goals)) {
    return goals;
  }

  if (goals && typeof goals === "object") {
    return Object.entries(goals).map(([period, goal]) => ({
      ...goal,
      period_type: goal.period_type || period,
    }));
  }

  return [];
}

function getActiveGoal(goals, period) {
  const today = getLocalDate();

  const versions = goals.filter(
    (goal) => goal.period_type === period
  );

  const current = versions.find((goal) => {
    const started =
      !goal.valid_from || goal.valid_from <= today;

    const notEnded =
      !goal.valid_to || goal.valid_to >= today;

    return started && notEnded;
  });

  if (current) return current;

  return (
    [...versions].sort((a, b) =>
      String(b.valid_from || "").localeCompare(
        String(a.valid_from || "")
      )
    )[0] || null
  );
}

function getError(error) {
  const data = error?.response?.data;

  if (data?.message) return data.message;

  if (data?.errors) {
    return Object.values(data.errors).flat().join(" ");
  }

  return error?.message || "عملیات ناموفق بود.";
}


/* =====================================
   Persian Calendar Component
===================================== */

function PersianCalendar({
  value,
  onChange,
  disabled,
}) {
  const selectedParts = value
    ? getJalaliPartsFromISO(value)
    : getJalaliPartsFromISO(getLocalDate());

  const [isOpen, setIsOpen] = useState(false);

  const [visibleMonth, setVisibleMonth] = useState({
    year: selectedParts.year,
    month: selectedParts.month,
  });

  const calendarInfo = useMemo(
    () =>
      getJalaliMonthInfo(
        visibleMonth.year,
        visibleMonth.month
      ),
    [visibleMonth.year, visibleMonth.month]
  );

  const handleSelect = (date) => {
    onChange(date);
    setIsOpen(false);
  };

  const navigateMonth = (direction) => {
    setVisibleMonth((previous) =>
      changeJalaliMonth(previous, direction)
    );
  };

  return (
    <div className="relative w-full">

      {/* Selected date */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((previous) => !previous)}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-right text-sm text-slate-800 transition hover:border-indigo-400 hover:bg-white disabled:opacity-50"
      >

        <span className="flex items-center gap-2">

          <span className="material-symbols-outlined text-xl text-indigo-600">
            calendar_month
          </span>

          {value
            ? formatJalaliDate(value)
            : "انتخاب تاریخ شروع"}

        </span>

        <span className="material-symbols-outlined text-slate-400">
          {isOpen ? "expand_less" : "expand_more"}
        </span>

      </button>


      {/* Calendar panel */}
      {isOpen && (
        <div
          dir="rtl"
          className="absolute right-0 top-full z-[120] mt-2 w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
        >

          {/* Month navigation */}
          <div className="mb-4 flex items-center justify-between">

            <button
              type="button"
              onClick={() => navigateMonth(-1)}
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-700"
              aria-label="ماه قبل"
            >
              <span className="material-symbols-outlined">
                chevron_right
              </span>
            </button>

            <div className="font-bold text-slate-800">
              {getJalaliMonthTitle(
                visibleMonth.year,
                visibleMonth.month
              )}
            </div>

            <button
              type="button"
              onClick={() => navigateMonth(1)}
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-700"
              aria-label="ماه بعد"
            >
              <span className="material-symbols-outlined">
                chevron_left
              </span>
            </button>

          </div>


          {/* Weekdays */}
          <div className="mb-2 grid grid-cols-7 gap-1">

            {PERSIAN_WEEKDAYS.map((day, index) => (
              <div
                key={index}
                className="py-2 text-center text-xs font-bold text-slate-400"
              >
                {day}
              </div>
            ))}

          </div>


          {/* Calendar days */}
          <div className="grid grid-cols-7 gap-1">

            {calendarInfo.cells.map((cell, index) => {

              if (!cell) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="aspect-square"
                  />
                );
              }

              const isSelected =
                cell.isoDate === value;

              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => handleSelect(cell.isoDate)}
                  aria-label={`انتخاب روز ${cell.day}`}
                  aria-pressed={isSelected}
                  className={`aspect-square rounded-xl text-sm font-medium transition ${
                    isSelected
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-200"
                      : "text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                  }`}
                >
                  {persianNumber.format(cell.day)}
                </button>
              );
            })}

          </div>


          {/* Calendar footer */}
          <div className="mt-4 flex justify-between border-t border-slate-100 pt-3">

            <button
              type="button"
              onClick={() => {
                const today = getJalaliPartsFromISO(
                  getLocalDate()
                );

                setVisibleMonth({
                  year: today.year,
                  month: today.month,
                });
              }}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              ماه جاری
            </button>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              بستن تقویم
            </button>

          </div>

        </div>
      )}

    </div>
  );
}


/* =====================================
   Habit Form Modal
===================================== */

export default function HabitFormModal({
  habit,
  onClose,
}) {
  const isEditing = Boolean(habit);

  const activityTypesQuery = useActivityTypes();
  const mutations = useGoalMutations();

  const activityTypes = activityTypesQuery.data || [];

  const oldGoals = normalizeGoals(habit?.goals);

  const oldActivityType =
    habit?.activity_type?.id ||
    habit?.activity_type_id ||
    "";

  const [form, setForm] = useState(() => ({
    title: habit?.title || "",
    description: habit?.description || "",

    activity_type_id: oldActivityType,

    goal_direction: habit?.goal_direction || "increase",
    visibility: habit?.visibility || "private",

    start_date: habit?.start_date || getLocalDate(),

    daily: String(
      getActiveGoal(oldGoals, "daily")?.target_value ?? ""
    ),

    weekly: String(
      getActiveGoal(oldGoals, "weekly")?.target_value ?? ""
    ),

    monthly: String(
      getActiveGoal(oldGoals, "monthly")?.target_value ?? ""
    ),
  }));

  const [error, setError] = useState("");


  // Selected activity
  const selectedType = activityTypes.find(
    (type) => type.id === form.activity_type_id
  );

  const activityTypeInfo =
    selectedType || habit?.activity_type || {};

  const trackingMode = activityTypeInfo.tracking_mode;

  const defaultUnit = activityTypeInfo.default_unit || "";

  const isBoolean = trackingMode === "boolean";


  // Loading state
  const isPending =
    mutations.createHabit.isPending ||
    mutations.updateHabit.isPending ||
    mutations.updateGoals.isPending;


  // Automatically choose the first activity type when creating.
  useEffect(() => {
    if (
      isEditing ||
      form.activity_type_id ||
      activityTypes.length === 0
    ) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      activity_type_id: activityTypes[0].id,
    }));
  }, [
    activityTypes,
    isEditing,
    form.activity_type_id,
  ]);


  // Close on Escape
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape" && !isPending) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isPending, onClose]);


  // Form input handler
  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };


  // Persian calendar selection
  const handleStartDateChange = (gregorianISO) => {
    setForm((previous) => ({
      ...previous,
      start_date: gregorianISO,
    }));
  };


  // Build goal payload
  const buildGoals = () => {
    return PERIODS
      .filter(
        (period) =>
          String(form[period.key]).trim() !== ""
      )
      .map((period) => ({
        period_type: period.key,

        target_value: Number(form[period.key]),

        unit: isBoolean ? null : defaultUnit,
      }));
  };


  // Submit
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!form.title.trim()) {
      setError("عنوان عادت را وارد کن.");
      return;
    }

    if (!isEditing && !form.activity_type_id) {
      setError("نوع فعالیت را انتخاب کن.");
      return;
    }

    if (!isEditing && !form.start_date) {
      setError("تاریخ شروع عادت را انتخاب کن.");
      return;
    }

    if (!trackingMode) {
      setError("نوع اندازه‌گیری فعالیت مشخص نیست.");
      return;
    }

    const goals = buildGoals();

    if (!isEditing && goals.length === 0) {
      setError("حداقل یک هدف تعریف کن.");
      return;
    }

    if (
      goals.some(
        (goal) =>
          !Number.isFinite(goal.target_value) ||
          goal.target_value <= 0
      )
    ) {
      setError(
        "مقادیر هدف باید عددی بزرگ‌تر از صفر باشند."
      );
      return;
    }

    if (
      !isBoolean &&
      goals.some((goal) => !goal.unit)
    ) {
      setError("واحد اندازه‌گیری فعالیت مشخص نیست.");
      return;
    }

    try {
      if (isEditing) {

        // Update basic habit information.
        await mutations.updateHabit.mutateAsync({
          habitId: habit.id,

          payload: {
            title: form.title.trim(),
            description: form.description.trim(),
            goal_direction: form.goal_direction,
            visibility: form.visibility,
          },
        });

        // Update goal versions only when a new value exists.
        if (goals.length > 0) {
          await mutations.updateGoals.mutateAsync({
            habitId: habit.id,

            payload: {
              goals,
            },
          });
        }

      } else {

        // Create a new habit.
        await mutations.createHabit.mutateAsync({
          activity_type_id: form.activity_type_id,
          title: form.title.trim(),
          description: form.description.trim(),
          goal_direction: form.goal_direction,
          visibility: form.visibility,
          start_date: form.start_date,
          goals,
        });

      }

      onClose();

    } catch (requestError) {
      setError(getError(requestError));
    }
  };


  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !isPending
        ) {
          onClose();
        }
      }}
    >

      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="habit-form-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >

        {/* Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-5">

          <div>

            <h2
              id="habit-form-title"
              className="text-lg font-extrabold text-slate-800"
            >
              {isEditing
                ? "ویرایش عادت"
                : "ایجاد عادت جدید"}
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              عادت‌های کوچک، تغییرات بزرگ می‌سازند.
            </p>

          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="بستن"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>

        </div>


        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 p-6"
        >

          {/* Title */}
          <div>

            <label
              htmlFor="habit-title"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              عنوان عادت
            </label>

            <input
              id="habit-title"
              name="title"
              value={form.title}
              onChange={handleChange}
              maxLength={150}
              required
              placeholder="مثلاً مطالعه روزانه"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white"
            />

          </div>


          {/* Activity Type */}
          <div>

            <label
              htmlFor="habit-activity-type"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              نوع فعالیت
            </label>

            <select
              id="habit-activity-type"
              name="activity_type_id"
              value={form.activity_type_id}
              onChange={handleChange}
              disabled={
                isEditing ||
                activityTypesQuery.isLoading ||
                activityTypesQuery.isError
              }
              required={!isEditing}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
            >

              <option value="">
                انتخاب نوع فعالیت
              </option>

              {activityTypes.map((type) => (
                <option
                  key={type.id}
                  value={type.id}
                >
                  {type.category?.name
                    ? `${type.category.name} — ${type.name}`
                    : type.name}
                </option>
              ))}

              {isEditing &&
                habit?.activity_type &&
                !activityTypes.some(
                  (type) => type.id === oldActivityType
                ) && (
                  <option value={oldActivityType}>
                    {habit.activity_type.name}
                  </option>
                )}

            </select>

            {activityTypesQuery.isLoading && (
              <p className="mt-2 text-xs text-slate-400">
                در حال دریافت انواع فعالیت...
              </p>
            )}

            {activityTypesQuery.isError && (
              <div className="mt-2 flex items-center justify-between gap-2">

                <p className="text-xs text-red-600">
                  دریافت انواع فعالیت ناموفق بود.
                </p>

                <button
                  type="button"
                  onClick={() => activityTypesQuery.refetch()}
                  className="text-xs font-semibold text-indigo-600"
                >
                  تلاش مجدد
                </button>

              </div>
            )}

            {isEditing && (
              <p className="mt-2 text-xs text-slate-400">
                نوع فعالیت پس از ایجاد عادت قابل تغییر نیست.
              </p>
            )}

          </div>


          {/* Tracking Mode */}
          {trackingMode && (
            <div>

              <label className="mb-2 block text-sm font-semibold text-slate-700">
                نوع اندازه‌گیری
              </label>

              <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3">

                <div className="flex items-center gap-3">

                  <span className="material-symbols-outlined text-xl text-indigo-600">
                    {trackingMode === "duration"
                      ? "schedule"
                      : trackingMode === "boolean"
                        ? "task_alt"
                        : "tag"}
                  </span>

                  <div>

                    <p className="text-sm font-bold text-slate-800">
                      {TRACKING_MODE_LABELS[trackingMode] ||
                        trackingMode}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {isBoolean
                        ? "ثبت انجام یا عدم انجام فعالیت"
                        : `واحد اندازه‌گیری: ${defaultUnit || "مشخص نشده"}`}
                    </p>

                  </div>

                </div>

                <span className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-indigo-700">
                  خودکار
                </span>

              </div>

              <p className="mt-2 text-xs text-slate-400">
                نوع اندازه‌گیری بر اساس فعالیت انتخاب‌شده تعیین می‌شود.
              </p>

            </div>
          )}


          {/* Description */}
          <div>

            <label
              htmlFor="habit-description"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              توضیحات
              <span className="mr-1 font-normal text-slate-400">
                (اختیاری)
              </span>
            </label>

            <textarea
              id="habit-description"
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={3}
              placeholder="توضیحات مربوط به عادت..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-indigo-400"
            />

          </div>


          {/* Direction and visibility */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

            <div>

              <label
                htmlFor="habit-direction"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                جهت هدف
              </label>

              <select
                id="habit-direction"
                name="goal_direction"
                value={form.goal_direction}
                onChange={handleChange}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-indigo-400"
              >

                {GOAL_DIRECTIONS.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                  >
                    {option.label}
                  </option>
                ))}

              </select>

            </div>


            <div>

              <label
                htmlFor="habit-visibility"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                سطح دسترسی
              </label>

              <select
                id="habit-visibility"
                name="visibility"
                value={form.visibility}
                onChange={handleChange}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-indigo-400"
              >

                {VISIBILITIES.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                  >
                    {option.label}
                  </option>
                ))}

              </select>

            </div>

          </div>


          {/* Persian Start Date */}
          {!isEditing && (
            <div>

              <label className="mb-2 block text-sm font-semibold text-slate-700">
                تاریخ شروع عادت
              </label>

              <PersianCalendar
                value={form.start_date}
                onChange={handleStartDateChange}
                disabled={isPending}
              />

              <p className="mt-2 text-xs text-slate-400">
                تاریخ به شمسی نمایش داده می‌شود و برای سرور به میلادی تبدیل می‌شود.
              </p>

            </div>
          )}


          {/* Goals */}
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">

            <h3 className="font-bold text-slate-800">
              هدف‌های عادت
            </h3>

            <p className="mt-1 text-xs leading-6 text-slate-500">
              حداقل یک بازه زمانی را مشخص کن.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">

              {PERIODS.map((period) => (

                <div key={period.key}>

                  <label
                    htmlFor={`habit-goal-${period.key}`}
                    className="mb-2 block text-xs font-semibold text-slate-600"
                  >
                    هدف {period.label}
                  </label>

                  <input
                    id={`habit-goal-${period.key}`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    name={period.key}
                    value={form[period.key]}
                    onChange={handleChange}
                    placeholder="مقدار"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none transition focus:border-indigo-400"
                  />

                  <p className="mt-1 text-[11px] text-slate-400">
                    {isBoolean
                      ? "دفعات انجام"
                      : defaultUnit || "واحد نامشخص"}
                  </p>

                </div>

              ))}

            </div>

          </div>


          {/* Error */}
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-600"
            >
              {error}
            </div>
          )}


          {/* Footer */}
          <div className="flex gap-3 border-t border-slate-100 pt-4">

            <button
              type="button"
              disabled={isPending}
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              انصراف
            </button>

            <button
              type="submit"
              disabled={
                isPending ||
                activityTypesQuery.isLoading ||
                (!isEditing && activityTypesQuery.isError)
              }
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >

              {isPending ? (
                <>
                  <span className="material-symbols-outlined animate-spin">
                    progress_activity
                  </span>
                  در حال ذخیره...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined">
                    check
                  </span>
                  {isEditing ? "ذخیره تغییرات" : "ایجاد عادت"}
                </>
              )}

            </button>

          </div>

        </form>

      </div>

    </div>
  );
}