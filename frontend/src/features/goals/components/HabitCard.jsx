import { useHabitSchedule } from "../hooks/useGoalsData";

function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits: 2,
  }).format(value ?? 0);
}


function getGoals(goals) {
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


const STATUS_LABELS = {
  active: "فعال",
  paused: "متوقف",
  completed: "تکمیل‌شده",
  cancelled: "لغوشده",
};


const PERIOD_LABELS = {
  daily: "روزانه",
  weekly: "هفتگی",
  monthly: "ماهانه",
};


const TRACKING_LABELS = {
  duration: "زمان‌محور",
  count: "تعدادی",
  quantity: "تعدادی",
  boolean: "انجام / عدم انجام",
};

const WEEKDAY_LABELS = {
  0: "شنبه",
  1: "یکشنبه",
  2: "دوشنبه",
  3: "سه‌شنبه",
  4: "چهارشنبه",
  5: "پنجشنبه",
  6: "جمعه",
};

function formatScheduleTime(value) {
  return value ? String(value).slice(0, 5) : "—";
}

function getCategoryIcon(category) {
  if (category.includes("ورزش")) {
    return "fitness_center";
  }

  if (
    category.includes("مطالعه") ||
    category.includes("درس")
  ) {
    return "menu_book";
  }

  if (category.includes("رشد")) {
    return "self_improvement";
  }

  if (category.includes("زمان")) {
    return "schedule";
  }

  if (category.includes("گوشی")) {
    return "phone_iphone";
  }

  return "track_changes";
}


const TODAY_STATUS_LABELS = {
  completed: "تکمیل شده",
  in_progress: "در حال انجام",
  missed: "انجام نشده",
  pending: "در انتظار انجام",
  upcoming: "برنامه‌ریزی‌شده",
  not_scheduled: "بدون برنامه",
  not_active: "عادت غیرفعال",
};


const TODAY_STATUS_STYLES = {
  completed: "bg-emerald-50 text-emerald-700",
  in_progress: "bg-blue-50 text-blue-700",
  missed: "bg-red-50 text-red-700",
  pending: "bg-amber-50 text-amber-700",
  upcoming: "bg-indigo-50 text-indigo-700",
  not_scheduled: "bg-slate-100 text-slate-500",
  not_active: "bg-slate-100 text-slate-400",
};


export default function HabitCard({
  habit,
  todayProgress,

  onToggleStatus,
  onEdit,

  onManageSchedule,
  onManageReminders,
  onLogActivity,
  onViewHistory,

  isUpdating = false,
}) {
  const goals = getGoals(habit.goals);

  const scheduleQuery = useHabitSchedule(habit.id);

  const schedules = scheduleQuery.data?.schedules || [];

  const activityType = habit.activity_type || {};

  const trackingMode =
    habit.tracking_mode || activityType.tracking_mode;

  const category =
    habit.category?.name ||
    activityType.category?.name ||
    "بدون دسته‌بندی";

  const dailyProgress = todayProgress?.progress_percent;

  const isActive =
    habit.status === "active" ||
    habit.status === "paused";


  return (
    <article className="w-full rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition-all hover:shadow-md">

      {/* =================================
          Header
      ================================= */}

      <div className="flex items-start justify-between gap-3">

        <div className="flex min-w-0 items-start gap-3">

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">

            <span className="material-symbols-outlined text-2xl">
              {getCategoryIcon(category)}
            </span>

          </div>


          <div className="min-w-0">

            <h3 className="break-words font-bold text-slate-800">
              {habit.title}
            </h3>

            <p className="mt-1 text-xs text-slate-400">
              {category}
            </p>

            {habit.description && (
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {habit.description}
              </p>
            )}

          </div>

        </div>


        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
            habit.status === "active"
              ? "bg-emerald-50 text-emerald-700"
              : habit.status === "paused"
                ? "bg-amber-50 text-amber-700"
                : "bg-slate-100 text-slate-500"
          }`}
        >
          {STATUS_LABELS[habit.status] || habit.status}
        </span>

      </div>


      {/* =================================
          Activity Type
      ================================= */}

      <div className="mt-5 flex flex-wrap gap-2">

        <span className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
          {TRACKING_LABELS[trackingMode] || "فعالیت"}
        </span>


        <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700">
          {activityType.name ||
            habit.activity_type_name ||
            "نوع فعالیت"}
        </span>


        {activityType.default_unit && (
          <span className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
            واحد: {activityType.default_unit}
          </span>
        )}


        {habit.visibility && (
          <span className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
            {habit.visibility === "private"
              ? "خصوصی"
              : habit.visibility === "friends"
                ? "دوستان"
                : "عمومی"}
          </span>
        )}

      </div>

      {/* =================================
          Weekly Schedule
      ================================= */}

      <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 p-4">

        <div className="mb-3 flex items-center gap-2">
          <span className="material-symbols-outlined text-lg text-indigo-600">
            schedule
          </span>

          <h4 className="text-sm font-bold text-slate-700">
            برنامه زمانی هفتگی
          </h4>
        </div>

        {scheduleQuery.isLoading && (
          <p className="text-xs text-slate-400">
            در حال دریافت ساعت‌ها...
          </p>
        )}

        {scheduleQuery.isError && (
          <p className="text-xs text-red-500">
            دریافت برنامه زمانی ناموفق بود.
          </p>
        )}

        {!scheduleQuery.isLoading &&
          !scheduleQuery.isError &&
          schedules.length > 0 && (

            <div className="flex flex-wrap gap-2">

              {schedules.map((slot) => (

                <div
                  key={slot.id}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                    slot.is_active
                      ? "border-indigo-100 bg-white text-slate-700"
                      : "border-slate-200 bg-slate-100 text-slate-400"
                  }`}
                >

                  <span className="font-bold">
                    {WEEKDAY_LABELS[slot.weekday] || "نامشخص"}
                  </span>

                  <span className="text-indigo-600">
                    {formatScheduleTime(slot.start_time)}
                    {" تا "}
                    {slot.end_time
                      ? formatScheduleTime(slot.end_time)
                      : "بدون ساعت پایان"}
                  </span>

                  {!slot.is_active && (
                    <span className="text-[10px]">
                      (غیرفعال)
                    </span>
                  )}

                </div>

              ))}

            </div>
          )}

        {!scheduleQuery.isLoading &&
          !scheduleQuery.isError &&
          schedules.length === 0 && (

            <p className="text-xs text-slate-400">
              هنوز برنامه هفتگی برای این عادت تنظیم نشده است.
            </p>
          )}

      </div>


      {/* =================================
          Daily Progress
      ================================= */}

      {todayProgress && (

        <div className="mt-5 rounded-xl bg-slate-50 p-4">

          <div className="mb-2 flex items-center justify-between gap-2">

            <span className="text-xs font-semibold text-slate-600">
              پیشرفت امروز
            </span>

            <span className="text-sm font-bold text-indigo-700">
              {dailyProgress != null
                ? `${formatNumber(dailyProgress)}٪`
                : "بدون اطلاعات"}
            </span>

          </div>


          <div
            className="h-2 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuenow={dailyProgress ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
          >

            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-500"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(0, dailyProgress ?? 0)
                )}%`,
              }}
            />

          </div>


          <p className="mt-2 text-xs text-slate-500">

            {formatNumber(todayProgress.current_value)}{" "}

            {todayProgress.current_value_unit || ""}

            {todayProgress.target_value != null && (
              <>
                {" "}از{" "}

                {formatNumber(todayProgress.target_value)}{" "}

                {todayProgress.unit || ""}
              </>
            )}

          </p>


          {todayProgress.status && (

            <div className="mt-3 flex items-center justify-between gap-2">

              <span className="text-xs text-slate-500">
                وضعیت امروز
              </span>

              <span
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  TODAY_STATUS_STYLES[todayProgress.status] ||
                  "bg-slate-100 text-slate-500"
                }`}
              >
                {TODAY_STATUS_LABELS[todayProgress.status] ||
                  "نامشخص"}
              </span>

            </div>

          )}

        </div>

      )}


      {/* =================================
          Goals
      ================================= */}

      {goals.length > 0 && (

        <div className="mt-5">

          <h4 className="mb-3 text-xs font-bold text-slate-500">
            هدف‌های تعریف‌شده
          </h4>


          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

            {goals.map((goal) => (

              <div
                key={goal.id || goal.period_type}
                className="rounded-xl border border-slate-100 p-3"
              >

                <p className="text-xs text-slate-400">
                  هدف{" "}

                  {PERIOD_LABELS[goal.period_type] ||
                    goal.period_type}
                </p>

                <p className="mt-2 font-bold text-slate-800">
                  {formatNumber(goal.target_value)}{" "}

                  {goal.unit || ""}
                </p>

              </div>

            ))}

          </div>

        </div>

      )}


      {/* =================================
          Actions
      ================================= */}

      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">

        {/* Activity Logging */}

        {habit.status === "active" && (

          <button
            type="button"
            onClick={() => onLogActivity?.(habit)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >

            <span className="material-symbols-outlined text-base">
              add_circle
            </span>

            ثبت فعالیت

          </button>

        )}


        {/* Weekly Schedule */}

        {isActive && (

          <button
            type="button"
            onClick={() => onManageSchedule?.(habit)}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-50 px-4 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-100"
          >

            <span className="material-symbols-outlined text-base">
              calendar_month
            </span>

            برنامه هفتگی

          </button>

        )}


        {/* Reminders */}

        {isActive && (

          <button
            type="button"
            onClick={() => onManageReminders?.(habit)}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-100"
          >

            <span className="material-symbols-outlined text-base">
              notifications_active
            </span>

            یادآورها

          </button>

        )}


        {/* Activity History */}

        <button
          type="button"
          onClick={() => onViewHistory?.(habit)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
        >

          <span className="material-symbols-outlined text-base">
            history
          </span>

          تاریخچه

        </button>


        {/* Edit */}

        <button
          type="button"
          onClick={() => onEdit?.(habit)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
        >

          <span className="material-symbols-outlined text-base">
            edit
          </span>

          ویرایش

        </button>


        {/* Pause / Activate */}

        {isActive && (

          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onToggleStatus?.(habit)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >

            <span className="material-symbols-outlined text-base">
              {habit.status === "active"
                ? "pause_circle"
                : "play_circle"}
            </span>

            {isUpdating
              ? "در حال ذخیره..."
              : habit.status === "active"
                ? "توقف موقت"
                : "فعال‌سازی مجدد"}

          </button>

        )}

      </div>

    </article>
  );
}