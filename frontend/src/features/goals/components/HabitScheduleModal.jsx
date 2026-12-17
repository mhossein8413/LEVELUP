import { useEffect, useRef, useState } from "react";

import { useHabitSchedule } from "../hooks/useGoalsData";
import { useGoalMutations } from "../hooks/useGoalMutations";


const WEEK_DAYS = [
  { value: 0, label: "شنبه", short: "ش" },
  { value: 1, label: "یکشنبه", short: "ی" },
  { value: 2, label: "دوشنبه", short: "د" },
  { value: 3, label: "سه‌شنبه", short: "س" },
  { value: 4, label: "چهارشنبه", short: "چ" },
  { value: 5, label: "پنجشنبه", short: "پ" },
  { value: 6, label: "جمعه", short: "ج" },
];


const HOURS = Array.from(
  { length: 24 },
  (_, index) => String(index).padStart(2, "0")
);


const MINUTES = Array.from(
  { length: 60 },
  (_, index) => String(index).padStart(2, "0")
);


const persianNumber = new Intl.NumberFormat("fa-IR", {
  useGrouping: false,
});


function toPersianNumber(value) {
  return persianNumber.format(Number(value));
}


function normalizeTime(value) {
  if (!value) return "";

  const match = String(value).match(/^(\d{2}):(\d{2})/);

  return match ? `${match[1]}:${match[2]}` : "";
}


/* =========================================
   Custom Time Picker
========================================= */

function TimePicker({
  label,
  value,
  onChange,
  disabled = false,
}) {
  const [hour, minute] = value
    ? value.split(":")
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
    <div className="min-w-0">

      <label className="mb-2 block text-xs font-semibold text-slate-500">
        {label}
      </label>

      <div
        dir="ltr"
        className={`flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 transition ${
          disabled
            ? "cursor-not-allowed bg-slate-100 opacity-50"
            : "focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100"
        }`}
      >

        {/* Hour */}

        <div className="min-w-0 flex-1">

          <select
            aria-label={`${label} - ساعت`}
            value={hour}
            onChange={(event) =>
              handleHourChange(event.target.value)
            }
            disabled={disabled}
            className="w-full appearance-none rounded-lg bg-slate-50 px-2 py-2.5 text-center text-base font-bold text-slate-800 outline-none transition hover:bg-indigo-50 disabled:cursor-not-allowed"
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


        {/* Minute */}

        <div className="min-w-0 flex-1">

          <select
            aria-label={`${label} - دقیقه`}
            value={minute}
            onChange={(event) =>
              handleMinuteChange(event.target.value)
            }
            disabled={disabled}
            className="w-full appearance-none rounded-lg bg-slate-50 px-2 py-2.5 text-center text-base font-bold text-slate-800 outline-none transition hover:bg-indigo-50 disabled:cursor-not-allowed"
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
   Habit Schedule Modal
========================================= */

export default function HabitScheduleModal({
  habit,
  onClose,
}) {
  const scheduleQuery = useHabitSchedule(habit?.id);

  const { updateSchedule } = useGoalMutations();

  const [slots, setSlots] = useState([]);
  const [formError, setFormError] = useState("");

  const nextLocalId = useRef(0);

  const isSaving = updateSchedule.isPending;


  /* =========================================
     Load Existing Schedule
  ========================================= */

  useEffect(() => {
    if (!scheduleQuery.data) return;

    const savedSchedules =
      scheduleQuery.data.schedules || [];

    setSlots(
      savedSchedules.map((slot, index) => ({
        localId: `saved-${slot.id || index}`,

        weekday: Number(slot.weekday),

        start_time: normalizeTime(slot.start_time),

        end_time: normalizeTime(slot.end_time),

        has_end_time: Boolean(slot.end_time),

        is_active: Boolean(slot.is_active),
      }))
    );

    setFormError("");

  }, [scheduleQuery.data]);


  /* =========================================
     Helpers
  ========================================= */

  const createSlot = (weekday) => ({
    localId: `new-${nextLocalId.current++}`,

    weekday,

    start_time: "",

    end_time: "",

    has_end_time: false,

    is_active: true,
  });


  const updateSlot = (localId, changes) => {
    setSlots((current) =>
      current.map((slot) =>
        slot.localId === localId
          ? { ...slot, ...changes }
          : slot
      )
    );
  };


  /* =========================================
     Weekday Toggle
  ========================================= */

  const handleDayToggle = (weekday, checked) => {
    setFormError("");

    if (checked) {

      const hasExistingSlots = slots.some(
        (slot) => slot.weekday === weekday
      );

      if (hasExistingSlots) {

        setSlots((current) =>
          current.map((slot) =>
            slot.weekday === weekday
              ? { ...slot, is_active: true }
              : slot
          )
        );

      } else {

        setSlots((current) => [
          ...current,
          createSlot(weekday),
        ]);

      }

      return;
    }


    setSlots((current) =>
      current
        .filter(
          (slot) =>
            !(
              slot.weekday === weekday &&
              !slot.start_time
            )
        )
        .map((slot) =>
          slot.weekday === weekday
            ? { ...slot, is_active: false }
            : slot
        )
    );
  };


  /* =========================================
     Add / Remove Time Slots
  ========================================= */

  const handleAddSlot = (weekday) => {
    setFormError("");

    setSlots((current) => [
      ...current,
      createSlot(weekday),
    ]);
  };


  const handleRemoveSlot = (localId) => {
    setFormError("");

    setSlots((current) =>
      current.filter(
        (slot) => slot.localId !== localId
      )
    );
  };


  /* =========================================
     Enable / Disable Time Slot
  ========================================= */

  const handleSlotActiveChange = (
    localId,
    checked
  ) => {
    const selectedSlot = slots.find(
      (slot) => slot.localId === localId
    );

    if (!selectedSlot) return;

    if (!checked && !selectedSlot.start_time) {

      handleRemoveSlot(localId);

      return;
    }

    updateSlot(localId, {
      is_active: checked,
    });
  };


  /* =========================================
     Submit Schedule
  ========================================= */

  const handleSubmit = async (event) => {
    event.preventDefault();

    setFormError("");


    // Validate active rows.

    const activeSlots = slots.filter(
      (slot) => slot.is_active
    );


    const missingStartTime = activeSlots.some(
      (slot) => !slot.start_time
    );

    if (missingStartTime) {
      setFormError(
        "لطفاً ساعت شروع تمام بازه‌های فعال را مشخص کن."
      );

      return;
    }


    const missingEndTime = activeSlots.some(
      (slot) =>
        slot.has_end_time &&
        !slot.end_time
    );

    if (missingEndTime) {
      setFormError(
        "برای بازه‌هایی که ساعت پایان دارند، ساعت پایان را هم انتخاب کن."
      );

      return;
    }


    // End time must be strictly greater than start time.
    const invalidTime = activeSlots.some(
      (slot) =>
        slot.has_end_time &&
        slot.end_time <= slot.start_time
    );

    if (invalidTime) {
      setFormError(
        "ساعت پایان هر بازه باید بعد از ساعت شروع همان بازه باشد."
      );

      return;
    }


    // Prevent duplicate time slots.

    const uniqueKeys = activeSlots.map(
      (slot) =>
        `${slot.weekday}-${slot.start_time}-${slot.end_time || ""}`
    );

    if (
      new Set(uniqueKeys).size !==
      uniqueKeys.length
    ) {
      setFormError(
        "برای یک روز، بازه زمانی تکراری ثبت شده است."
      );

      return;
    }


    // Build API payload.

    const payload = {
      schedules: slots.map((slot) => ({
        weekday: slot.weekday,

        start_time: slot.start_time,

        end_time:
          slot.has_end_time && slot.end_time
            ? slot.end_time
            : null,

        is_active: Boolean(slot.is_active),
      })),
    };


    try {

      await updateSchedule.mutateAsync({
        habitId: habit.id,
        payload,
      });

      onClose();

    } catch (error) {

      const apiMessage =
        error?.response?.data?.message ||
        error?.response?.data?.detail ||
        error?.message;

      setFormError(
        typeof apiMessage === "string"
          ? apiMessage
          : "ذخیره برنامه هفتگی انجام نشد."
      );

    }
  };


  /* =========================================
     Render
  ========================================= */

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !isSaving
        ) {
          onClose();
        }
      }}
    >

      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">

        {/* =================================
            Header
        ================================= */}

        <div className="flex items-center justify-between border-b border-slate-100 p-5 sm:p-6">

          <div>

            <div className="flex items-center gap-2">

              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <span className="material-symbols-outlined text-2xl">
                  calendar_month
                </span>
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-slate-800">
                  برنامه هفتگی عادت
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {habit?.title}
                </p>
              </div>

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


        {/* =================================
            Content
        ================================= */}

        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">

          {scheduleQuery.isLoading && (

            <div className="flex min-h-48 flex-col items-center justify-center gap-3">

              <span className="material-symbols-outlined animate-spin text-4xl text-indigo-600">
                progress_activity
              </span>

              <p className="text-sm text-slate-500">
                در حال دریافت برنامه هفتگی...
              </p>

            </div>

          )}


          {scheduleQuery.isError && (

            <div className="rounded-2xl border border-red-100 bg-red-50 p-5 text-center">

              <span className="material-symbols-outlined text-3xl text-red-500">
                error
              </span>

              <p className="mt-2 text-sm text-red-600">
                {scheduleQuery.error?.message ||
                  "دریافت برنامه ناموفق بود."}
              </p>

              <button
                type="button"
                onClick={() => scheduleQuery.refetch()}
                className="mt-4 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700"
              >
                تلاش مجدد
              </button>

            </div>

          )}


          {!scheduleQuery.isLoading &&
            !scheduleQuery.isError && (

              <form
                id="habit-schedule-form"
                onSubmit={handleSubmit}
                className="space-y-5"
              >

                {/* Explanation */}

                <div className="flex gap-3 rounded-2xl border border-indigo-100 bg-indigo-50 p-4">

                  <span className="material-symbols-outlined mt-0.5 text-xl text-indigo-600">
                    info
                  </span>

                  <p className="text-sm leading-7 text-indigo-800">
                    روزهایی را که می‌خواهی این عادت را انجام بدهی انتخاب کن.
                    برای هر روز می‌توانی چند بازه زمانی تعریف کنی.
                    ساعت پایان اختیاری است.
                  </p>

                </div>


                {/* Weekdays */}

                <div className="space-y-4">

                  {WEEK_DAYS.map((day) => {

                    const daySlots = slots.filter(
                      (slot) =>
                        slot.weekday === day.value
                    );

                    const dayIsActive =
                      daySlots.some(
                        (slot) => slot.is_active
                      );


                    return (

                      <section
                        key={day.value}
                        className={`overflow-hidden rounded-2xl border transition ${
                          dayIsActive
                            ? "border-indigo-200 bg-indigo-50/30"
                            : "border-slate-200 bg-white"
                        }`}
                      >

                        {/* Day header */}

                        <div className="flex items-center justify-between gap-3 p-4">

                          <label className="flex cursor-pointer items-center gap-3">

                            <input
                              type="checkbox"
                              checked={dayIsActive}
                              onChange={(event) =>
                                handleDayToggle(
                                  day.value,
                                  event.target.checked
                                )
                              }
                              disabled={isSaving}
                              className="h-5 w-5 accent-indigo-600"
                            />

                            <span className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold ${
                              dayIsActive
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-100 text-slate-500"
                            }`}>
                              {day.short}
                            </span>

                            <div>

                              <p className="font-bold text-slate-800">
                                {day.label}
                              </p>

                              <p className="mt-0.5 text-xs text-slate-400">
                                {dayIsActive
                                  ? `${toPersianNumber(daySlots.filter((slot) => slot.is_active).length)} بازه فعال`
                                  : "بدون برنامه فعال"}
                              </p>

                            </div>

                          </label>


                          {dayIsActive && (

                            <button
                              type="button"
                              onClick={() =>
                                handleAddSlot(day.value)
                              }
                              disabled={isSaving}
                              className="flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-indigo-600 shadow-sm transition hover:bg-indigo-100 disabled:opacity-40"
                            >
                              <span className="material-symbols-outlined text-base">
                                add
                              </span>

                              افزودن بازه
                            </button>

                          )}

                        </div>


                        {/* Time slots */}

                        {daySlots.length > 0 && (

                          <div className="space-y-3 border-t border-slate-100 p-4">

                            {daySlots.map((slot, index) => (

                              <div
                                key={slot.localId}
                                className={`rounded-2xl border p-4 transition ${
                                  slot.is_active
                                    ? "border-slate-200 bg-white"
                                    : "border-slate-100 bg-slate-50 opacity-60"
                                }`}
                              >

                                {/* Slot Header */}

                                <div className="mb-4 flex items-center justify-between">

                                  <label className="flex cursor-pointer items-center gap-2">

                                    <input
                                      type="checkbox"
                                      checked={slot.is_active}
                                      onChange={(event) =>
                                        handleSlotActiveChange(
                                          slot.localId,
                                          event.target.checked
                                        )
                                      }
                                      disabled={isSaving}
                                      className="h-4 w-4 accent-indigo-600"
                                    />

                                    <span className="text-xs font-bold text-slate-700">
                                      بازه {toPersianNumber(index + 1)}
                                    </span>

                                    {!slot.is_active && (
                                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-500">
                                        غیرفعال
                                      </span>
                                    )}

                                  </label>


                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveSlot(
                                        slot.localId
                                      )
                                    }
                                    disabled={isSaving}
                                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                                  >
                                    <span className="material-symbols-outlined text-base">
                                      delete
                                    </span>

                                    حذف بازه
                                  </button>

                                </div>


                                {/* Time fields */}

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                                  <TimePicker
                                    label="ساعت شروع"
                                    value={slot.start_time}
                                    disabled={
                                      !slot.is_active ||
                                      isSaving
                                    }
                                    onChange={(value) =>
                                      updateSlot(
                                        slot.localId,
                                        { start_time: value }
                                      )
                                    }
                                  />


                                  {slot.has_end_time && (

                                    <TimePicker
                                      label="ساعت پایان"
                                      value={slot.end_time}
                                      disabled={
                                        !slot.is_active ||
                                        isSaving
                                      }
                                      onChange={(value) =>
                                        updateSlot(
                                          slot.localId,
                                          { end_time: value }
                                        )
                                      }
                                    />

                                  )}

                                </div>


                                {/* End time toggle */}

                                {slot.is_active && (

                                  <div className="mt-4 border-t border-slate-100 pt-3">

                                    {slot.has_end_time ? (

                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateSlot(
                                            slot.localId,
                                            {
                                              has_end_time: false,
                                              end_time: "",
                                            }
                                          )
                                        }
                                        disabled={isSaving}
                                        className="flex items-center gap-1 text-xs font-semibold text-slate-500 transition hover:text-red-600"
                                      >

                                        <span className="material-symbols-outlined text-base">
                                          remove_circle_outline
                                        </span>

                                        حذف ساعت پایان

                                      </button>

                                    ) : (

                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateSlot(
                                            slot.localId,
                                            {
                                              has_end_time: true,
                                              end_time: "",
                                            }
                                          )
                                        }
                                        disabled={isSaving}
                                        className="flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-800"
                                      >

                                        <span className="material-symbols-outlined text-base">
                                          add_circle_outline
                                        </span>

                                        تعیین ساعت پایان

                                      </button>

                                    )}

                                  </div>

                                )}

                              </div>

                            ))}

                          </div>

                        )}

                      </section>

                    );

                  })}

                </div>


                {/* Form error */}

                {formError && (

                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-600"
                  >

                    <span className="material-symbols-outlined text-lg">
                      error
                    </span>

                    {formError}

                  </div>

                )}


                <p className="text-xs leading-6 text-slate-400">
                  برای حذف کامل برنامه یک روز، تمام بازه‌های آن روز را حذف کن.
                  برای غیرفعال کردن موقت برنامه، تیک روز یا بازه را بردار.
                </p>

              </form>

            )}

        </div>


        {/* =================================
            Footer
        ================================= */}

        {!scheduleQuery.isLoading &&
          !scheduleQuery.isError && (

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-white p-5 sm:flex-row sm:justify-end sm:p-6">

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
                form="habit-schedule-form"
                disabled={isSaving}
                className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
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

                    ذخیره برنامه
                  </>

                )}

              </button>

            </div>

          )}

      </div>

    </div>
  );
}