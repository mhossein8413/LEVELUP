import { useState } from "react";

import { useHabitReminders } from "../hooks/useGoalsData";

import { useGoalMutations } from "../hooks/useGoalMutations";


/* =========================================
   Constants
========================================= */

const HOURS = Array.from(
  { length: 24 },
  (_, index) => String(index).padStart(2, "0")
);

const MINUTES = Array.from(
  { length: 60 },
  (_, index) => String(index).padStart(2, "0")
);

const CHANNEL_LABELS = {
  push: "اعلان Push",
  email: "ایمیل",
};


/* =========================================
   Helpers
========================================= */

function toPersianNumber(value) {
  return new Intl.NumberFormat("fa-IR", {
    useGrouping: false,
  }).format(Number(value));
}


function normalizeTime(value) {
  if (!value) return "";

  const match = String(value).match(/^(\d{1,2}):(\d{2})/);

  if (!match) return "";

  return `${match[1].padStart(2, "0")}:${match[2]}`;
}


function formatTime(value) {
  const normalized = normalizeTime(value);

  if (!normalized) {
    return "نامشخص";
  }

  const [hour, minute] = normalized.split(":");

  return `${toPersianNumber(hour)}:${toPersianNumber(minute)}`;
}


function getErrorMessage(error) {
  const data = error?.response?.data;

  if (typeof data?.message === "string") {
    return data.message;
  }

  if (typeof data?.detail === "string") {
    return data.detail;
  }

  if (typeof error?.message === "string") {
    return error.message;
  }

  return "عملیات انجام نشد. دوباره تلاش کن.";
}


/* =========================================
   Reminder Time Picker
========================================= */

function ReminderTimePicker({
  value,
  onChange,
  disabled = false,
}) {
  const normalized = normalizeTime(value);

  const [hour, minute] = normalized
    ? normalized.split(":")
    : ["", ""];

  const handleHourChange = (newHour) => {
    if (!newHour) {
      onChange("");
      return;
    }

    onChange(`${newHour}:${minute || "00"}`);
  };


  const handleMinuteChange = (newMinute) => {
    if (!newMinute) return;

    onChange(`${hour || "00"}:${newMinute}`);
  };


  return (
    <div className="space-y-2">

      <label className="block text-xs font-semibold text-slate-500">
        ساعت یادآوری
      </label>

      <div
        dir="ltr"
        className={`flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 transition ${
          disabled
            ? "cursor-not-allowed opacity-50"
            : "focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100"
        }`}
      >

        <div className="min-w-0 flex-1">

          <select
            aria-label="ساعت"
            value={hour}
            onChange={(event) =>
              handleHourChange(event.target.value)
            }
            disabled={disabled}
            className="w-full appearance-none rounded-lg bg-slate-50 px-2 py-3 text-center text-base font-bold text-slate-800 outline-none hover:bg-indigo-50 disabled:cursor-not-allowed"
          >

            <option value="">
              ساعت
            </option>

            {HOURS.map((item) => (
              <option key={item} value={item}>
                {toPersianNumber(item)}
              </option>
            ))}

          </select>

        </div>


        <span className="text-xl font-extrabold text-indigo-500">
          :
        </span>


        <div className="min-w-0 flex-1">

          <select
            aria-label="دقیقه"
            value={minute}
            onChange={(event) =>
              handleMinuteChange(event.target.value)
            }
            disabled={disabled}
            className="w-full appearance-none rounded-lg bg-slate-50 px-2 py-3 text-center text-base font-bold text-slate-800 outline-none hover:bg-indigo-50 disabled:cursor-not-allowed"
          >

            <option value="">
              دقیقه
            </option>

            {MINUTES.map((item) => (
              <option key={item} value={item}>
                {toPersianNumber(item)}
              </option>
            ))}

          </select>

        </div>

      </div>

    </div>
  );
}


/* =========================================
   Habit Reminders Modal
========================================= */

export default function HabitRemindersModal({
  habit,
  onClose,
}) {
  const remindersQuery = useHabitReminders(habit?.id);

  const {
    createReminder,
    updateReminder,
    deleteReminder,
  } = useGoalMutations();


  // Form state

  const [form, setForm] = useState(null);

  const [editingReminderId, setEditingReminderId] =
    useState(null);


  // UI states

  const [formError, setFormError] = useState("");

  const [actionError, setActionError] = useState("");

  const [confirmDeleteId, setConfirmDeleteId] =
    useState(null);


  const reminders = remindersQuery.data || [];


  const isSaving =
    createReminder.isPending ||
    updateReminder.isPending;

  const isDeleting = deleteReminder.isPending;

  const isBusy = isSaving || isDeleting;


  /* =========================================
     Open Create Form
  ========================================= */

  const handleAddReminder = () => {
    setActionError("");
    setFormError("");

    setEditingReminderId(null);

    setForm({
      remind_at: "",
      channel: "push",
      is_active: true,
    });
  };


  /* =========================================
     Open Edit Form
  ========================================= */

  const handleEditReminder = (reminder) => {
    setActionError("");
    setFormError("");

    setEditingReminderId(reminder.id);

    setForm({
      remind_at: normalizeTime(reminder.remind_at),
      channel: reminder.channel,
      is_active: Boolean(reminder.is_active),
    });
  };


  /* =========================================
     Close Form
  ========================================= */

  const handleCancelForm = () => {
    setForm(null);
    setEditingReminderId(null);
    setFormError("");
  };


  /* =========================================
     Form Change
  ========================================= */

  const handleFormChange = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setFormError("");
  };


  /* =========================================
     Create / Update Reminder
  ========================================= */

  const handleSubmit = async (event) => {
    event.preventDefault();

    setFormError("");
    setActionError("");


    if (!form?.remind_at) {
      setFormError(
        "لطفاً ساعت یادآوری را انتخاب کن."
      );

      return;
    }


    const remindAt = normalizeTime(form.remind_at);

    if (!remindAt) {
      setFormError(
        "ساعت واردشده معتبر نیست."
      );

      return;
    }


    if (!["push", "email"].includes(form.channel)) {
      setFormError(
        "کانال یادآوری معتبر نیست."
      );

      return;
    }


    const payload = {
      remind_at: remindAt,

      channel: form.channel,

      is_active: Boolean(form.is_active),
    };


    try {

      if (editingReminderId) {

        await updateReminder.mutateAsync({
          habitId: habit.id,

          reminderId: editingReminderId,

          payload,
        });

      } else {

        await createReminder.mutateAsync({
          habitId: habit.id,

          payload,
        });

      }


      setForm(null);

      setEditingReminderId(null);

      setFormError("");

    } catch (error) {

      setFormError(getErrorMessage(error));

    }
  };


  /* =========================================
     Toggle Reminder
  ========================================= */

  const handleToggleReminder = async (reminder) => {
    setActionError("");

    try {

      await updateReminder.mutateAsync({
        habitId: habit.id,

        reminderId: reminder.id,

        payload: {
          is_active: !reminder.is_active,
        },
      });

    } catch (error) {

      setActionError(getErrorMessage(error));

    }
  };


  /* =========================================
     Delete Reminder
  ========================================= */

  const handleDeleteReminder = async (reminderId) => {
    setActionError("");

    try {

      await deleteReminder.mutateAsync({
        habitId: habit.id,

        reminderId,
      });

      setConfirmDeleteId(null);

      if (editingReminderId === reminderId) {
        handleCancelForm();
      }

    } catch (error) {

      setActionError(getErrorMessage(error));

    }
  };


  /* =========================================
     Render
  ========================================= */

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !isBusy
        ) {
          onClose();
        }
      }}
    >

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="habit-reminders-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
      >

        {/* =================================
            Header
        ================================= */}

        <div className="flex items-center justify-between border-b border-slate-100 p-5 sm:p-6">

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">

              <span className="material-symbols-outlined text-2xl">
                notifications_active
              </span>

            </div>

            <div>

              <h2
                id="habit-reminders-title"
                className="text-lg font-extrabold text-slate-800"
              >
                یادآورهای عادت
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {habit?.title}
              </p>

            </div>

          </div>


          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="بستن"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >

            <span className="material-symbols-outlined">
              close
            </span>

          </button>

        </div>


        {/* =================================
            Content
        ================================= */}

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">

          {/* Info */}

          <div className="flex gap-3 rounded-2xl border border-amber-100 bg-amber-50 p-4">

            <span className="material-symbols-outlined mt-0.5 text-xl text-amber-600">
              info
            </span>

            <div className="text-sm leading-7 text-amber-800">

              <p className="font-bold">
                تنظیم یادآورها
              </p>

              <p>
                برای هر عادت می‌توانی چند یادآور با ساعت و کانال متفاوت تعریف کنی.
              </p>

              <p className="mt-1 text-xs text-amber-700">
                در این مرحله تنظیمات ذخیره می‌شوند؛ ارسال واقعی Push و Email به سرویس اعلان‌ها نیاز دارد.
              </p>

            </div>

          </div>


          {/* Action Error */}

          {actionError && (

            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600"
            >
              {actionError}
            </div>

          )}


          {/* =================================
              Create / Edit Form
          ================================= */}

          {form && (

            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 sm:p-5"
            >

              <div className="flex items-center justify-between">

                <h3 className="font-bold text-slate-800">

                  {editingReminderId
                    ? "ویرایش یادآور"
                    : "افزودن یادآور جدید"}

                </h3>

                <button
                  type="button"
                  onClick={handleCancelForm}
                  disabled={isSaving}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-white hover:text-slate-700"
                  aria-label="بستن فرم"
                >

                  <span className="material-symbols-outlined">
                    close
                  </span>

                </button>

              </div>


              {/* Time */}

              <ReminderTimePicker
                value={form.remind_at}
                disabled={isSaving}
                onChange={(value) =>
                  handleFormChange("remind_at", value)
                }
              />


              {/* Channel */}

              <div className="space-y-2">

                <label className="block text-xs font-semibold text-slate-500">
                  کانال یادآوری
                </label>

                <div className="grid grid-cols-2 gap-3">

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      handleFormChange("channel", "push")
                    }
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition ${
                      form.channel === "push"
                        ? "border-indigo-300 bg-indigo-100 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-500 hover:border-indigo-200"
                    }`}
                  >

                    <span className="material-symbols-outlined text-lg">
                      notifications
                    </span>

                    اعلان Push

                  </button>


                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      handleFormChange("channel", "email")
                    }
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition ${
                      form.channel === "email"
                        ? "border-indigo-300 bg-indigo-100 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-500 hover:border-indigo-200"
                    }`}
                  >

                    <span className="material-symbols-outlined text-lg">
                      mail
                    </span>

                    ایمیل

                  </button>

                </div>

              </div>


              {/* Active state */}

              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">

                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(event) =>
                    handleFormChange(
                      "is_active",
                      event.target.checked
                    )
                  }
                  disabled={isSaving}
                  className="h-4 w-4 accent-indigo-600"
                />

                <span className="text-sm font-medium text-slate-700">
                  یادآور از ابتدا فعال باشد
                </span>

              </label>


              {/* Form error */}

              {formError && (

                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600"
                >
                  {formError}
                </div>

              )}


              {/* Form actions */}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  onClick={handleCancelForm}
                  disabled={isSaving}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  انصراف
                </button>


                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >

                  {isSaving ? (

                    <>
                      <span className="material-symbols-outlined animate-spin text-lg">
                        progress_activity
                      </span>

                      در حال ذخیره...

                    </>

                  ) : (

                    <>
                      <span className="material-symbols-outlined text-lg">
                        save
                      </span>

                      {editingReminderId
                        ? "ذخیره تغییرات"
                        : "ثبت یادآور"}

                    </>

                  )}

                </button>

              </div>

            </form>

          )}


          {/* =================================
              Reminders List Header
          ================================= */}

          <div className="flex items-center justify-between gap-3">

            <div>

              <h3 className="font-bold text-slate-800">
                یادآورهای ثبت‌شده
              </h3>

              <p className="mt-1 text-xs text-slate-400">
                {toPersianNumber(reminders.length)} یادآور
              </p>

            </div>


            {!form && (

              <button
                type="button"
                onClick={handleAddReminder}
                disabled={isBusy}
                className="flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >

                <span className="material-symbols-outlined text-lg">
                  add
                </span>

                افزودن یادآور

              </button>

            )}

          </div>


          {/* =================================
              Loading
          ================================= */}

          {remindersQuery.isLoading && (

            <div className="flex min-h-32 flex-col items-center justify-center gap-3">

              <span className="material-symbols-outlined animate-spin text-3xl text-indigo-600">
                progress_activity
              </span>

              <p className="text-sm text-slate-500">
                در حال دریافت یادآورها...
              </p>

            </div>

          )}


          {/* =================================
              Error
          ================================= */}

          {remindersQuery.isError && (

            <div className="rounded-2xl border border-red-100 bg-red-50 p-5 text-center">

              <p className="text-sm text-red-600">
                {remindersQuery.error?.message ||
                  "دریافت یادآورها ناموفق بود."}
              </p>

              <button
                type="button"
                onClick={() => remindersQuery.refetch()}
                className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-700"
              >
                تلاش مجدد
              </button>

            </div>

          )}


          {/* =================================
              Empty State
          ================================= */}

          {!remindersQuery.isLoading &&
            !remindersQuery.isError &&
            reminders.length === 0 && (

              <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-10 text-center">

                <span className="material-symbols-outlined text-4xl text-slate-300">
                  notifications_off
                </span>

                <p className="mt-3 font-semibold text-slate-600">
                  هنوز یادآوری ثبت نشده است.
                </p>

                <p className="mt-2 text-xs text-slate-400">
                  برای این عادت اولین یادآور را تعریف کن.
                </p>

                {!form && (

                  <button
                    type="button"
                    onClick={handleAddReminder}
                    className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-700"
                  >
                    ایجاد اولین یادآور
                  </button>

                )}

              </div>

            )}


          {/* =================================
              Reminders List
          ================================= */}

          {!remindersQuery.isLoading &&
            !remindersQuery.isError &&
            reminders.length > 0 && (

              <div className="space-y-3">

                {reminders.map((reminder) => (

                  <article
                    key={reminder.id}
                    className={`rounded-2xl border p-4 transition ${
                      reminder.is_active
                        ? "border-slate-200 bg-white"
                        : "border-slate-100 bg-slate-50 opacity-75"
                    }`}
                  >

                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

                      {/* Reminder information */}

                      <div className="flex items-center gap-3">

                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                          reminder.is_active
                            ? "bg-amber-50 text-amber-600"
                            : "bg-slate-100 text-slate-400"
                        }`}>

                          <span className="material-symbols-outlined text-xl">
                            schedule
                          </span>

                        </div>


                        <div>

                          <p className="text-lg font-extrabold tracking-wide text-slate-800">
                            {formatTime(reminder.remind_at)}
                          </p>

                          <div className="mt-1 flex flex-wrap items-center gap-2">

                            <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">
                              {CHANNEL_LABELS[reminder.channel] ||
                                reminder.channel}
                            </span>


                            <span className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                              reminder.is_active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-200 text-slate-500"
                            }`}>
                              {reminder.is_active
                                ? "فعال"
                                : "غیرفعال"}
                            </span>

                          </div>

                        </div>

                      </div>


                      {/* Actions */}

                      <div className="flex flex-wrap items-center gap-2">

                        <button
                          type="button"
                          onClick={() =>
                            handleToggleReminder(reminder)
                          }
                          disabled={isBusy}
                          className={`rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                            reminder.is_active
                              ? "bg-amber-50 text-amber-700 hover:bg-amber-100"
                              : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          {reminder.is_active
                            ? "غیرفعال کردن"
                            : "فعال کردن"}
                        </button>


                        <button
                          type="button"
                          onClick={() =>
                            handleEditReminder(reminder)
                          }
                          disabled={isBusy}
                          className="rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined align-middle text-base">
                            edit
                          </span>

                          <span className="mr-1">
                            ویرایش
                          </span>
                        </button>


                        {confirmDeleteId === reminder.id ? (

                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteReminder(reminder.id)
                              }
                              disabled={isBusy}
                              className="rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                            >
                              تأیید حذف
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteId(null)
                              }
                              disabled={isBusy}
                              className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-200"
                            >
                              انصراف
                            </button>

                          </>

                        ) : (

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(reminder.id)
                            }
                            disabled={isBusy}
                            aria-label="حذف یادآور"
                            className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-500 transition hover:bg-red-100 hover:text-red-700 disabled:opacity-50"
                          >

                            <span className="material-symbols-outlined text-lg">
                              delete
                            </span>

                          </button>

                        )}

                      </div>

                    </div>

                  </article>

                ))}

              </div>

            )}

        </div>


        {/* =================================
            Footer
        ================================= */}

        <div className="flex justify-end border-t border-slate-100 p-5 sm:p-6">

          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-xl border border-slate-200 px-6 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            بستن
          </button>

        </div>

      </div>

    </div>
  );
}