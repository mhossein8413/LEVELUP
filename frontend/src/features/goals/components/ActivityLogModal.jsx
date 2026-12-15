import { useState } from "react";

import { useTrackingMutations } from "../hooks/useTrackingMutations";


const OUTCOME_OPTIONS = [
  {
    value: "neutral",
    label: "بدون ارزیابی",
  },
  {
    value: "success",
    label: "موفق",
  },
  {
    value: "partial",
    label: "نسبی",
  },
  {
    value: "failure",
    label: "ناموفق",
  },
];


const TRACKING_LABELS = {
  duration: "زمان‌محور",
  count: "تعدادی",
  quantity: "تعدادی",
  boolean: "انجام / عدم انجام",
};


function normalizeNumericInput(value) {
  return String(value)
    .replace(/[۰-۹]/g, (digit) =>
      String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))
    )
    .replace(/[٠-٩]/g, (digit) =>
      String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))
    )
    .replace(/[٫,]/g, ".")
    .replace(/٬/g, "")
    .trim();
}


function getErrorMessage(error) {
  const data = error?.response?.data;

  return (
    data?.message ||
    data?.detail ||
    error?.message ||
    "ثبت فعالیت انجام نشد. دوباره تلاش کن."
  );
}


export default function ActivityLogModal({
  habit,
  onClose,
  onSuccess,
}) {
  const { createActivity } = useTrackingMutations();

  const activityType = habit?.activity_type || {};

  const trackingMode = activityType.tracking_mode;

  const defaultUnit = activityType.default_unit;

  const [durationMinutes, setDurationMinutes] =
    useState("");

  const [quantity, setQuantity] = useState("");

  const [completed, setCompleted] = useState(false);

  const [outcome, setOutcome] = useState("neutral");

  const [note, setNote] = useState("");

  const [formError, setFormError] = useState("");

  const isSaving = createActivity.isPending;


  /* =========================================
     Submit
  ========================================= */

  const handleSubmit = async (event) => {
    event.preventDefault();

    setFormError("");

    const activityTypeId = activityType.id;

    if (!habit?.id || !activityTypeId) {
      setFormError(
        "اطلاعات عادت یا نوع فعالیت معتبر نیست."
      );
      return;
    }

    if (!["duration", "count", "quantity", "boolean"].includes(trackingMode)) {
      setFormError(
        "نوع اندازه‌گیری این فعالیت پشتیبانی نمی‌شود."
      );
      return;
    }

    const payload = {
      habit_id: habit.id,
      activity_type_id: activityTypeId,
      outcome,
      note: note.trim() || null,
    };


    /* =====================================
       Duration
    ===================================== */

    if (trackingMode === "duration") {
      const normalized = normalizeNumericInput(
        durationMinutes
      );

      const minutes = Number(normalized);

      if (
        !normalized ||
        !Number.isFinite(minutes) ||
        minutes <= 0
      ) {
        setFormError(
          "مدت فعالیت باید عددی بزرگ‌تر از صفر باشد."
        );
        return;
      }

      const seconds = minutes * 60;

      if (
        Math.abs(seconds - Math.round(seconds)) > 1e-8
      ) {
        setFormError(
          "مدت فعالیت باید به ثانیه کامل قابل تبدیل باشد."
        );
        return;
      }

      payload.duration_minutes = minutes;
    }


    /* =====================================
       Count / Quantity
    ===================================== */

    if (
      trackingMode === "count" ||
      trackingMode === "quantity"
    ) {
      const normalized = normalizeNumericInput(quantity);

      const amount = Number(normalized);

      if (
        !normalized ||
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        setFormError(
          "مقدار فعالیت باید عددی بزرگ‌تر از صفر باشد."
        );
        return;
      }

      const decimalPart = normalized.split(".")[1] || "";

      if (decimalPart.length > 2) {
        setFormError(
          "مقدار فعالیت حداکثر دو رقم اعشار می‌تواند داشته باشد."
        );
        return;
      }

      if (!defaultUnit) {
        setFormError(
          "واحد پیش‌فرض این نوع فعالیت مشخص نشده است."
        );
        return;
      }

      payload.quantity = amount;
      payload.unit = defaultUnit;
    }


    /* =====================================
       Boolean
    ===================================== */

    if (trackingMode === "boolean") {
      if (!completed) {
        setFormError(
          "برای ثبت فعالیت باید انجام‌شدن آن را تأیید کنی."
        );
        return;
      }

      payload.completed = true;
    }


    /* =====================================
       API Request
    ===================================== */

    try {
      const response =
        await createActivity.mutateAsync(payload);

      onSuccess?.(response?.activity);

      onClose();

    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  };


  /* =========================================
     Render
  ========================================= */

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !isSaving
        ) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-log-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
      >

        {/* Header */}

        <div className="flex items-center justify-between border-b border-slate-100 p-5 sm:p-6">

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <span className="material-symbols-outlined text-2xl">
                edit_note
              </span>
            </div>

            <div>
              <h2
                id="activity-log-title"
                className="text-lg font-extrabold text-slate-800"
              >
                ثبت فعالیت روزانه
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {habit.title}
              </p>
            </div>

          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="بستن"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>

        </div>


        {/* Form */}

        <form
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6"
        >

          {/* Habit Information */}

          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">

            <p className="text-xs text-slate-500">
              عادت انتخاب‌شده
            </p>

            <p className="mt-2 font-bold text-slate-800">
              {habit.title}
            </p>

            <div className="mt-3 flex flex-wrap gap-2">

              <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
                {TRACKING_LABELS[trackingMode] || trackingMode}
              </span>

              {defaultUnit && (
                <span className="rounded-lg bg-white px-3 py-1.5 text-xs text-slate-600">
                  واحد: {defaultUnit}
                </span>
              )}

            </div>

          </div>


          {/* Duration */}

          {trackingMode === "duration" && (

            <div className="space-y-2">

              <label
                htmlFor="duration-minutes"
                className="block text-sm font-bold text-slate-700"
              >
                مدت فعالیت
              </label>

              <div className="relative">

                <input
                  id="duration-minutes"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  autoFocus
                  value={durationMinutes}
                  onChange={(event) =>
                    setDurationMinutes(event.target.value)
                  }
                  placeholder="مثلاً ۳۰"
                  disabled={isSaving}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 pl-16 text-base font-semibold text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />

                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                  دقیقه
                </span>

              </div>

              <p className="text-xs text-slate-400">
                مدت فعالیت را به دقیقه وارد کن.
              </p>

            </div>

          )}


          {/* Count / Quantity */}

          {(trackingMode === "count" ||
            trackingMode === "quantity") && (

            <div className="space-y-2">

              <label
                htmlFor="activity-quantity"
                className="block text-sm font-bold text-slate-700"
              >
                مقدار فعالیت
              </label>

              <div className="relative">

                <input
                  id="activity-quantity"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  autoFocus
                  value={quantity}
                  onChange={(event) =>
                    setQuantity(event.target.value)
                  }
                  placeholder="مقدار انجام‌شده"
                  disabled={isSaving}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 pl-20 text-base font-semibold text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />

                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                  {defaultUnit}
                </span>

              </div>

              <p className="text-xs text-slate-400">
                واحد اندازه‌گیری از نوع فعالیت گرفته شده و قابل تغییر نیست.
              </p>

            </div>

          )}


          {/* Boolean */}

          {trackingMode === "boolean" && (

            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-emerald-300 hover:bg-emerald-50/40">

              <input
                type="checkbox"
                checked={completed}
                onChange={(event) =>
                  setCompleted(event.target.checked)
                }
                disabled={isSaving}
                className="h-5 w-5 accent-emerald-600"
              />

              <div className="flex-1">

                <p className="font-bold text-slate-800">
                  این فعالیت را انجام داده‌ام
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  با تأیید این گزینه، فعالیت ثبت می‌شود.
                </p>

              </div>

              <span className="material-symbols-outlined text-2xl text-emerald-600">
                task_alt
              </span>

            </label>

          )}


          {/* Outcome */}

          <div className="space-y-2">

            <label
              htmlFor="activity-outcome"
              className="block text-sm font-bold text-slate-700"
            >
              نتیجه فعالیت
            </label>

            <select
              id="activity-outcome"
              value={outcome}
              onChange={(event) =>
                setOutcome(event.target.value)
              }
              disabled={isSaving}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-indigo-400"
            >
              {OUTCOME_OPTIONS.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                >
                  {option.label}
                </option>
              ))}
            </select>

          </div>


          {/* Note */}

          <div className="space-y-2">

            <label
              htmlFor="activity-note"
              className="block text-sm font-bold text-slate-700"
            >
              یادداشت
              <span className="mr-1 text-xs font-normal text-slate-400">
                (اختیاری)
              </span>
            </label>

            <textarea
              id="activity-note"
              rows={3}
              value={note}
              onChange={(event) =>
                setNote(event.target.value)
              }
              maxLength={2000}
              placeholder="درباره فعالیت امروزت چیزی بنویس..."
              disabled={isSaving}
              className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm leading-7 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />

          </div>


          {/* Date information */}

          <div className="flex gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-6 text-blue-700">

            <span className="material-symbols-outlined text-base">
              info
            </span>

            تاریخ فعالیت به‌صورت خودکار براساس منطقه زمانی حساب کاربری ثبت می‌شود.

          </div>


          {/* Error */}

          {formError && (

            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-600"
            >
              {formError}
            </div>

          )}


          {/* Footer actions */}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">

            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              انصراف
            </button>


            <button
              type="submit"
              disabled={isSaving}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >

              {isSaving ? (

                <>
                  <span className="material-symbols-outlined animate-spin text-lg">
                    progress_activity
                  </span>

                  در حال ثبت...

                </>

              ) : (

                <>
                  <span className="material-symbols-outlined text-lg">
                    save
                  </span>

                  ثبت فعالیت

                </>

              )}

            </button>

          </div>

        </form>

      </div>

    </div>
  );
}