import { useState } from "react";

import ActivityLogModal from "./ActivityLogModal";

function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits: 2,
  }).format(value ?? 0);
}

function GoalProgress({ title, goal }) {
  if (!goal) return null;

  const percent =
    typeof goal.progress_percent === "number"
      ? Math.min(100, Math.max(0, goal.progress_percent))
      : null;

  const reached = goal.is_target_reached === true;

  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">
          {title}
        </span>

        <span
          className={`text-xs font-bold ${
            reached ? "text-emerald-600" : "text-indigo-600"
          }`}
        >
          {reached
            ? "تکمیل شد"
            : percent !== null
              ? `${formatNumber(percent)}٪`
              : "در حال ثبت"}
        </span>
      </div>

      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-slate-800">
          {formatNumber(goal.current_value)}{" "}
          {goal.current_value_unit || goal.unit || ""}
        </span>

        <span className="text-xs text-slate-400">
          از {formatNumber(goal.target_value)} {goal.unit || ""}
        </span>
      </div>

      {percent !== null && (
        <div
          className="h-2 overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              reached ? "bg-emerald-500" : "bg-indigo-600"
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  );
}

function HabitCard({ habit, onLog }) {
  const canLogActivity = habit.can_log_activity === true;

  let scheduleMessage = "";

  if (habit.schedule?.status === "upcoming") {
    scheduleMessage = `ثبت فعالیت از ساعت ${habit.schedule.start_time} فعال می‌شود.`;
  } else if (habit.schedule?.status === "expired") {
    scheduleMessage = "بازه زمانی ثبت فعالیت به پایان رسیده است.";
  } else if (!canLogActivity) {
    scheduleMessage = "در حال حاضر امکان ثبت فعالیت وجود ندارد.";
  }

  return (
    <article className="rounded-2xl border border-slate-100 bg-white p-4 transition-shadow hover:shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-bold text-slate-800">
            {habit.title}
          </h3>

          {habit.description && (
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {habit.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              فعال
            </span>

            <button
              type="button"
              onClick={() => onLog(habit)}
              disabled={!habit.activity_type_id || !canLogActivity}
              title={
                !canLogActivity
                  ? scheduleMessage
                  : "ثبت فعالیت"
              }
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-base">
                add
              </span>

              ثبت فعالیت
            </button>
          </div>

          {!canLogActivity && scheduleMessage && (
            <p className="text-xs text-amber-600">
              {scheduleMessage}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <GoalProgress
          title="هدف روزانه"
          goal={habit.goals?.daily}
        />

        <GoalProgress
          title="هدف هفتگی"
          goal={habit.goals?.weekly}
        />
      </div>

      {!habit.goals?.daily && !habit.goals?.weekly && (
        <p className="mt-3 text-xs text-slate-400">
          برای این عادت هنوز هدف روزانه یا هفتگی ثبت نشده است.
        </p>
      )}
    </article>
  );
}

export default function HabitsOverview({ habits = [] }) {
  const [selectedHabit, setSelectedHabit] = useState(null);

  const openActivityModal = (habit) => {
    setSelectedHabit(habit);
  };

  const closeActivityModal = () => {
    setSelectedHabit(null);
  };

  return (
    <>
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-2xl text-emerald-600">
              track_changes
            </span>

            <h2 className="text-lg font-bold text-slate-800">
              اهداف و عادت‌های من
            </h2>
          </div>

          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
            {formatNumber(habits.length)} عادت
          </span>
        </div>

        {habits.length > 0 ? (
          <div className="space-y-3">
            {habits.map((habit) => (
              <HabitCard
                key={habit.id}
                habit={habit}
                onLog={openActivityModal}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
            <span className="material-symbols-outlined text-4xl text-slate-300">
              event_note
            </span>

            <h3 className="mt-3 font-bold text-slate-700">
              هنوز عادتی ثبت نکرده‌ای
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-400">
              بعد از ایجاد اولین عادت، هدف‌های روزانه و هفتگی و میزان پیشرفت آن را اینجا مشاهده می‌کنی.
            </p>
          </div>
        )}
      </section>

      {/* Activity logging modal */}
      {selectedHabit && (
        <ActivityLogModal
          habit={selectedHabit}
          onClose={closeActivityModal}
        />
      )}
    </>
  );
}
