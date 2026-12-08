
import { useEffect, useState } from "react";

import { useCreateActivity } from "../hooks/useCreateActivity";

function getErrorMessage(error) {
  const data = error?.response?.data;

  if (data?.message) return data.message;

  if (data?.errors) {
    return Object.values(data.errors).flat().join(" ");
  }

  return error?.message || "ثبت فعالیت ناموفق بود.";
}

export default function ActivityLogModal({ habit, onClose }) {
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const createActivity = useCreateActivity();

  const trackingMode = habit.tracking_mode;
  const goalUnit =
    habit.goals?.daily?.unit ||
    habit.goals?.weekly?.unit ||
    habit.goals?.monthly?.unit ||
    "";

  const isBoolean = trackingMode === "boolean";
  const isDuration = trackingMode === "duration";
  const isCount =
    trackingMode === "count" ||
    trackingMode === "quantity";

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape" && !createActivity.isPending) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [onClose, createActivity.isPending]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    setErrorMessage("");

    if (!habit.activity_type_id) {
      setErrorMessage("شناسه نوع فعالیت در اطلاعات عادت موجود نیست.");
      return;
    }

    if (!isBoolean) {
      const numericValue = Number(value);

      if (!value || !Number.isFinite(numericValue) || numericValue <= 0) {
        setErrorMessage("لطفاً یک مقدار معتبر و بزرگ‌تر از صفر وارد کن.");
        return;
      }
    }

    const payload = {
      habit_id: habit.id,
      activity_type_id: habit.activity_type_id,
      outcome: "success",
      note: note.trim() || null,
    };

    if (isDuration) {
      payload.duration_minutes = Number(value);
    } else if (isCount) {
      if (!goalUnit) {
        setErrorMessage("واحد اندازه‌گیری این عادت مشخص نیست.");
        return;
      }

      payload.quantity = Number(value);
      payload.unit = goalUnit;
    } else if (isBoolean) {
      payload.completed = true;
    } else {
      setErrorMessage("نوع اندازه‌گیری این فعالیت پشتیبانی نمی‌شود.");
      return;
    }

    try {
      await createActivity.mutateAsync(payload);
      setSubmitted(true);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-modal-title"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !createActivity.isPending
        ) {
          onClose();
        }
      }}
    >
      <div
        dir="rtl"
        className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl"
      >
        {/* Modal header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <span className="material-symbols-outlined text-xl">
                edit_note
              </span>
            </div>

            <div>
              <h2
                id="activity-modal-title"
                className="font-bold text-slate-800"
              >
                ثبت فعالیت
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                {habit.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={createActivity.isPending}
            aria-label="بستن"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Modal body */}
        <div className="p-5">
          {submitted ? (
            <div className="py-5 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <span className="material-symbols-outlined text-4xl">
                  check_circle
                </span>
              </div>

              <h3 className="mt-4 text-lg font-bold text-slate-800">
                فعالیت ثبت شد!
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-500">
                اطلاعات داشبورد به‌روزرسانی می‌شود.
              </p>

              <button
                type="button"
                onClick={onClose}
                className="mt-6 w-full rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-indigo-700"
              >
                بستن
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Tracking mode */}
              {isDuration && (
                <div>
                  <label
                    htmlFor="activity-duration"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    مدت فعالیت
                  </label>

                  <div className="relative">
                    <input
                      id="activity-duration"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={value}
                      onChange={(event) => setValue(event.target.value)}
                      placeholder="مثلاً ۳۰"
                      autoFocus
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pl-16 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
                    />

                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                      دقیقه
                    </span>
                  </div>
                </div>
              )}

              {isCount && (
                <div>
                  <label
                    htmlFor="activity-quantity"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    مقدار انجام‌شده
                  </label>

                  <div className="relative">
                    <input
                      id="activity-quantity"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={value}
                      onChange={(event) => setValue(event.target.value)}
                      placeholder="مقدار را وارد کن"
                      autoFocus
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pl-20 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
                    />

                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                      {goalUnit}
                    </span>
                  </div>
                </div>
              )}

              {isBoolean && (
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-3xl text-emerald-600">
                      task_alt
                    </span>

                    <div>
                      <p className="font-bold text-slate-800">
                        فعالیت را انجام داده‌ای؟
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        با ثبت این فرم، انجام فعالیت تأیید می‌شود.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Note */}
              <div>
                <label
                  htmlFor="activity-note"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  توضیحات
                  <span className="mr-1 font-normal text-slate-400">
                    (اختیاری)
                  </span>
                </label>

                <textarea
                  id="activity-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  placeholder="توضیحات مربوط به فعالیت..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              {/* Error */}
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-600"
                >
                  {errorMessage}
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={createActivity.isPending}
                  className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  انصراف
                </button>

                <button
                  type="submit"
                  disabled={createActivity.isPending}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {createActivity.isPending ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-lg">
                        progress_activity
                      </span>
                      در حال ثبت...
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-lg">
                        check
                      </span>
                      ثبت فعالیت
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
