import { useMemo, useState } from "react";

import {
  useHabits,
  useWeeklyMatrix,
} from "../../features/goals/hooks/useGoalsData";

import { useGoalMutations } from "../../features/goals/hooks/useGoalMutations";

import HabitCard from "../../features/goals/components/HabitCard";
import HabitFormModal from "../../features/goals/components/HabitFormModal";
import HabitScheduleModal from "../../features/goals/components/HabitScheduleModal";
import HabitRemindersModal from "../../features/goals/components/HabitRemindersModal";
import ActivityLogModal from "../../features/goals/components/ActivityLogModal";
import HabitActivityHistoryModal from "../../features/goals/components/HabitActivityHistoryModal";


/* =========================================
   Summary Card
========================================= */

function SummaryCard({
  title,
  value,
  description,
  icon,
}) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between gap-3">

        <div>

          <p className="text-sm text-slate-500">
            {title}
          </p>

          <p className="mt-3 text-3xl font-extrabold text-slate-800">
            {value}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            {description}
          </p>

        </div>


        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">

          <span className="material-symbols-outlined text-2xl">
            {icon}
          </span>

        </div>

      </div>

    </div>
  );
}


/* =========================================
   Goals Page
========================================= */

export default function GoalsPage() {

  // =====================================
  // Modal states
  // =====================================

  const [isFormOpen, setIsFormOpen] = useState(false);

  const [editingHabit, setEditingHabit] = useState(null);

  const [scheduleHabit, setScheduleHabit] = useState(null);

  const [reminderHabit, setReminderHabit] = useState(null);

  const [activityHabit, setActivityHabit] = useState(null);

  const [historyHabit, setHistoryHabit] = useState(null);


  // =====================================
  // Filter states
  // =====================================

  const [search, setSearch] = useState("");

  const [categoryFilter, setCategoryFilter] = useState("all");

  const [statusFilter, setStatusFilter] = useState("all");


  // =====================================
  // Feedback states
  // =====================================

  const [actionError, setActionError] = useState("");

  const [activitySuccess, setActivitySuccess] = useState("");


  // =====================================
  // API queries
  // =====================================

  const habitsQuery = useHabits();

  const matrixQuery = useWeeklyMatrix();


  // =====================================
  // API mutations
  // =====================================

  const { updateHabit } = useGoalMutations();


  // =====================================
  // Data
  // =====================================

  const habits = habitsQuery.data || [];

  const matrixHabits = matrixQuery.data?.habits || [];


  // =====================================
  // Create / Edit Habit
  // =====================================

  const openCreateModal = () => {
    setEditingHabit(null);

    setActionError("");

    setIsFormOpen(true);
  };


  const openEditModal = (habit) => {
    setEditingHabit(habit);

    setActionError("");

    setIsFormOpen(true);
  };


  const closeFormModal = () => {
    setIsFormOpen(false);

    setEditingHabit(null);
  };


  // =====================================
  // Weekly Schedule
  // =====================================

  const openScheduleModal = (habit) => {
    setReminderHabit(null);

    setActivityHabit(null);

    setHistoryHabit(null);

    setScheduleHabit(habit);
  };


  const closeScheduleModal = () => {
    setScheduleHabit(null);
  };


  // =====================================
  // Reminders
  // =====================================

  const openReminderModal = (habit) => {
    setScheduleHabit(null);

    setActivityHabit(null);

    setHistoryHabit(null);

    setReminderHabit(habit);
  };


  const closeReminderModal = () => {
    setReminderHabit(null);
  };


  // =====================================
  // Activity Logging
  // =====================================

  const openActivityModal = (habit) => {
    setActionError("");

    setActivitySuccess("");

    setScheduleHabit(null);

    setReminderHabit(null);

    setHistoryHabit(null);

    setActivityHabit(habit);
  };


  const closeActivityModal = () => {
    setActivityHabit(null);
  };


  const handleActivitySuccess = () => {
    setActivityHabit(null);

    setActivitySuccess(
      "فعالیت با موفقیت ثبت شد و در انتظار تأیید قرار گرفت."
    );
  };


  // =====================================
  // Activity History
  // =====================================

  const openHistoryModal = (habit) => {
    setScheduleHabit(null);

    setReminderHabit(null);

    setActivityHabit(null);

    setHistoryHabit(habit);
  };


  const closeHistoryModal = () => {
    setHistoryHabit(null);
  };


  // =====================================
  // Summary calculations
  // =====================================

  const activeCount = habits.filter(
    (habit) => habit.status === "active"
  ).length;


  const pausedCount = habits.filter(
    (habit) => habit.status === "paused"
  ).length;


  const weeklyRate =
    matrixQuery.data?.summary?.completion_rate;


  // =====================================
  // Category list
  // =====================================

  const categories = useMemo(() => {
    return [
      ...new Set(
        habits.map(
          (habit) =>
            habit.category?.name ||
            habit.activity_type?.category?.name ||
            "بدون دسته‌بندی"
        )
      ),
    ];
  }, [habits]);


  // =====================================
  // Search and filter
  // =====================================

  const filteredHabits = useMemo(() => {

    return habits.filter((habit) => {

      const category =
        habit.category?.name ||
        habit.activity_type?.category?.name ||
        "بدون دسته‌بندی";


      const searchMatch = [
        habit.title,
        habit.description,
        category,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase());


      const categoryMatch =
        categoryFilter === "all" ||
        category === categoryFilter;


      const statusMatch =
        statusFilter === "all" ||
        habit.status === statusFilter;


      return (
        searchMatch &&
        categoryMatch &&
        statusMatch
      );
    });

  }, [
    habits,
    search,
    categoryFilter,
    statusFilter,
  ]);


  // =====================================
  // Toggle Habit Status
  // =====================================

  const handleToggleStatus = async (habit) => {

    setActionError("");

    const newStatus =
      habit.status === "active"
        ? "paused"
        : "active";


    try {

      await updateHabit.mutateAsync({
        habitId: habit.id,

        payload: {
          status: newStatus,
        },
      });

    } catch (error) {

      setActionError(
        error?.response?.data?.message ||
        error?.message ||
        "تغییر وضعیت عادت انجام نشد."
      );

    }
  };


  // =====================================
  // Loading
  // =====================================

  if (habitsQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">

        <span className="material-symbols-outlined animate-spin text-4xl text-indigo-600">
          progress_activity
        </span>

        <p className="text-sm text-slate-500">
          در حال دریافت عادت‌ها...
        </p>

      </div>
    );
  }


  // =====================================
  // Error
  // =====================================

  if (habitsQuery.isError) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-red-100 bg-red-50 p-6 text-center">

        <span className="material-symbols-outlined text-3xl text-red-500">
          error
        </span>

        <h2 className="mt-3 font-bold text-red-700">
          دریافت عادت‌ها ناموفق بود
        </h2>

        <p className="mt-2 text-sm text-red-600">
          {habitsQuery.error?.message}
        </p>

        <button
          type="button"
          onClick={() => habitsQuery.refetch()}
          className="mt-4 rounded-xl bg-red-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-red-700"
        >
          تلاش مجدد
        </button>

      </div>
    );
  }


  // =====================================
  // Main Page
  // =====================================

  return (
    <div
      dir="rtl"
      className="mx-auto w-full max-w-7xl space-y-6"
    >

      {/* =================================
          Page Header
      ================================= */}

      <section className="relative overflow-hidden rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">

        <div className="pointer-events-none absolute -left-12 -top-12 h-48 w-48 rounded-full bg-indigo-100/70 blur-3xl" />

        <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-center">

          <div>

            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">

              <span className="material-symbols-outlined text-base">
                verified
              </span>

              سیستم انضباط و روتین هوشمند

            </div>


            <h1 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">
              اهداف و عادت‌های روزانه
            </h1>


            <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-500">
              کوچک‌ترین قدم‌های روزانه، بزرگ‌ترین تحولات آینده را می‌سازند.
              استمرار خود را با قدم‌های کوچک حفظ کن.
            </p>

          </div>


          <div className="flex shrink-0 items-center gap-3">

            <button
              type="button"
              onClick={openCreateModal}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-700 hover:shadow-lg active:scale-[0.98]"
            >

              <span className="material-symbols-outlined text-xl">
                add_circle
              </span>

              افزودن عادت جدید

            </button>


            <span className="hidden text-3xl text-emerald-600 sm:block">

              <span className="material-symbols-outlined text-3xl">
                track_changes
              </span>

            </span>

          </div>

        </div>

      </section>


      {/* =================================
          Activity Success
      ================================= */}

      {activitySuccess && (

        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >

          <span className="material-symbols-outlined text-xl">
            check_circle
          </span>

          {activitySuccess}

          <button
            type="button"
            onClick={() => setActivitySuccess("")}
            className="mr-auto rounded-lg p-1 transition hover:bg-emerald-100"
            aria-label="بستن پیام"
          >
            <span className="material-symbols-outlined text-lg">
              close
            </span>
          </button>

        </div>

      )}


      {/* =================================
          Summary Cards
      ================================= */}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        <SummaryCard
          title="کل عادت‌ها"
          value={new Intl.NumberFormat("fa-IR").format(habits.length)}
          description="تمام عادت‌های ثبت‌شده"
          icon="track_changes"
        />


        <SummaryCard
          title="عادت‌های فعال"
          value={new Intl.NumberFormat("fa-IR").format(activeCount)}
          description="عادت‌های در حال پیگیری"
          icon="task_alt"
        />


        <SummaryCard
          title="عادت‌های متوقف‌شده"
          value={new Intl.NumberFormat("fa-IR").format(pausedCount)}
          description="قابل فعال‌سازی مجدد"
          icon="pause_circle"
        />


        <SummaryCard
          title="پایبندی هفتگی"
          value={
            matrixQuery.isLoading
              ? "..."
              : weeklyRate != null
                ? `${new Intl.NumberFormat("fa-IR").format(weeklyRate)}٪`
                : "—"
          }
          description="بر اساس اطلاعات پیشرفت هفتگی"
          icon="insights"
        />

      </section>


      {/* =================================
          Habits Section
      ================================= */}

      <section className="space-y-4">

        {/* Section Header and Filters */}

        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">

          <div>

            <h2 className="text-lg font-bold text-slate-800">
              عادت‌های من
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              مدیریت و پیگیری روتین‌های روزانه
            </p>

          </div>


          {/* Filters */}

          <div className="flex flex-col gap-2 sm:flex-row">

            <input
              type="search"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="جست‌وجوی عادت..."
              className="min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:w-56"
            />


            <select
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(event.target.value)
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            >

              <option value="all">
                همه دسته‌ها
              </option>

              {categories.map((category) => (

                <option
                  key={category}
                  value={category}
                >
                  {category}
                </option>

              ))}

            </select>


            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            >

              <option value="all">
                همه وضعیت‌ها
              </option>

              <option value="active">
                فعال
              </option>

              <option value="paused">
                متوقف
              </option>

              <option value="completed">
                تکمیل‌شده
              </option>

              <option value="cancelled">
                لغوشده
              </option>

            </select>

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


        {/* Habit Cards */}

        {filteredHabits.length > 0 ? (

          <div
            className={`grid grid-cols-1 gap-4 ${
              filteredHabits.length > 1
                ? "xl:grid-cols-2"
                : ""
            }`}
          >

            {filteredHabits.map((habit) => {

              const matrixHabit = matrixHabits.find(
                (item) => item.id === habit.id
              );


              const todayProgress =
                matrixHabit?.days?.find(
                  (day) => day.is_today
                );


              return (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  todayProgress={todayProgress}
                  onToggleStatus={handleToggleStatus}
                  onEdit={openEditModal}
                  onManageSchedule={openScheduleModal}
                  onManageReminders={openReminderModal}
                  onLogActivity={openActivityModal}
                  onViewHistory={openHistoryModal}
                  isUpdating={updateHabit.isPending}
                />
              );
            })}

          </div>

        ) : (

          /* Empty State */

          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">

            <span className="material-symbols-outlined text-5xl text-slate-300">
              event_note
            </span>

            <h3 className="mt-3 font-bold text-slate-700">
              عادتی برای نمایش وجود ندارد
            </h3>

            <p className="mt-2 text-sm text-slate-400">
              فیلترها را تغییر بده یا اولین عادت خودت را ایجاد کن.
            </p>


            {habits.length === 0 && (

              <button
                type="button"
                onClick={openCreateModal}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-indigo-700"
              >

                <span className="material-symbols-outlined">
                  add
                </span>

                ایجاد اولین عادت

              </button>

            )}

          </div>

        )}

      </section>


      {/* =================================
          Create / Edit Habit Modal
      ================================= */}

      {isFormOpen && (

        <HabitFormModal
          key={editingHabit?.id || "new-habit"}
          habit={editingHabit}
          onClose={closeFormModal}
        />

      )}


      {/* =================================
          Weekly Schedule Modal
      ================================= */}

      {scheduleHabit && (

        <HabitScheduleModal
          key={scheduleHabit.id}
          habit={scheduleHabit}
          onClose={closeScheduleModal}
        />

      )}


      {/* =================================
          Reminders Modal
      ================================= */}

      {reminderHabit && (

        <HabitRemindersModal
          key={reminderHabit.id}
          habit={reminderHabit}
          onClose={closeReminderModal}
        />

      )}


      {/* =================================
          Activity Logging Modal
      ================================= */}

      {activityHabit && (

        <ActivityLogModal
          key={activityHabit.id}
          habit={activityHabit}
          onClose={closeActivityModal}
          onSuccess={handleActivitySuccess}
        />

      )}


      {/* =================================
          Activity History Modal
      ================================= */}

      {historyHabit && (

        <HabitActivityHistoryModal
          key={historyHabit.id}
          habit={historyHabit}
          onClose={closeHistoryModal}
        />

      )}

    </div>
  );
}