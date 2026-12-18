function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR").format(value);
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function formatDate(dateString) {
  if (!dateString) return "";

  const date = new Date(`${dateString}T12:00:00`);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("fa-IR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function getLevelProgress(gamification) {
  const providedPercent = toFiniteNumber(
    gamification?.progress_percent
  );

  if (providedPercent !== null) {
    return Math.min(100, Math.max(0, providedPercent));
  }

  const currentXp = toFiniteNumber(
    gamification?.xp_in_current_level
  );

  const requiredXp = toFiniteNumber(
    gamification?.xp_required_for_next_level
  );

  if (
    currentXp === null ||
    requiredXp === null ||
    requiredXp <= 0
  ) {
    return null;
  }

  return Math.min(
    100,
    Math.max(0, (currentXp / requiredXp) * 100)
  );
}

export default function DashboardHeader({ dashboard }) {
  const user = dashboard?.user || {};
  const streak = dashboard?.streak;
  const gamification = dashboard?.gamification;

  const name = user.name || "دوست عزیز";

  const currentStreak = toFiniteNumber(
    streak?.current_streak
  );

  const longestStreak = toFiniteNumber(
    streak?.longest_streak
  );

  const totalXp = toFiniteNumber(
    gamification?.total_xp
  );

  const level = toFiniteNumber(
    gamification?.level
  );

  const currentLevelXp = toFiniteNumber(
    gamification?.xp_in_current_level
  );

  const requiredLevelXp = toFiniteNumber(
    gamification?.xp_required_for_next_level
  );

  const nextLevel = toFiniteNumber(
    gamification?.next_level
  );

  const levelTitle =
    gamification?.level_title ||
    (level !== null
      ? `سطح ${formatNumber(level)}`
      : "سطح کاربری");

  const progressPercent = getLevelProgress(
    gamification
  );

  const remainingXp =
    currentLevelXp !== null &&
    requiredLevelXp !== null
      ? Math.max(0, requiredLevelXp - currentLevelXp)
      : null;

  return (
    <section className="relative overflow-hidden rounded-2xl bg-surface-container-lowest p-5 shadow-sm sm:p-7">

      {/* Decorative background */}
      <div className="pointer-events-none absolute -left-12 -top-12 h-64 w-64 rounded-full bg-primary-fixed/40 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-12 right-1/3 h-48 w-48 rounded-full bg-secondary-container/40 blur-3xl" />

      <div className="relative z-10 flex flex-col justify-between gap-6 xl:flex-row xl:items-center">

        {/* Welcome section */}
        <div className="min-w-0 max-w-2xl space-y-3">

          <div className="inline-flex items-center gap-2 rounded-full bg-primary-fixed px-4 py-1.5 text-xs font-semibold text-on-primary-fixed">

            <span className="material-symbols-outlined text-base">
              verified
            </span>

            <span>
              هر روز بهتر از دیروز، در کنار دیگران!
            </span>

          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
            صبح‌بخیر، {name}!
            <span className="mr-2">☀️</span>
          </h1>

          <p className="text-sm font-medium leading-7 text-on-surface-variant sm:text-base">
            آماده‌ای امروز یک قدم از دیروزت بهتر باشی؟
            پیشرفت‌های کوچک تو، مسیر موفقیتت را می‌سازند.
          </p>

          {/* Streak information */}
          <div className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-surface-container-low px-4 py-3">

            <span className="material-symbols-outlined text-xl text-error">
              local_fire_department
            </span>

            {currentStreak !== null ? (
              <>
                <span className="text-sm font-bold text-on-surface">
                  {formatNumber(currentStreak)} روز زنجیره پیوستگی
                </span>

                <span className="text-outline-variant">
                  |
                </span>

                <span className="text-xs text-on-surface-variant">
                  رکورد شخصی:{" "}
                  {longestStreak !== null
                    ? `${formatNumber(longestStreak)} روز`
                    : "—"}
                </span>
              </>
            ) : (
              <span className="text-xs text-on-surface-variant">
                اطلاعات استمرار هنوز در دسترس نیست.
              </span>
            )}

          </div>

          {/* Date */}
          {dashboard?.date && (
            <div className="flex items-center gap-2 text-xs text-on-surface-variant">

              <span className="material-symbols-outlined text-base">
                calendar_today
              </span>

              <span>
                {formatDate(dashboard.date)}
              </span>

            </div>
          )}

        </div>

        {/* Level and XP card */}
        <div className="w-full space-y-4 rounded-2xl bg-surface-container-low/90 p-5 shadow-sm xl:max-w-sm">

          <div className="flex items-center justify-between gap-3">

            <div className="flex min-w-0 items-center gap-3">

              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-lg font-extrabold text-on-primary">

                {level !== null
                  ? formatNumber(level)
                  : "—"}

              </div>

              <div className="min-w-0">

                <p className="truncate text-sm font-bold text-on-surface">
                  {levelTitle}
                </p>

                <p className="mt-1 text-xs font-semibold text-secondary">
                  {nextLevel !== null
                    ? `مسیر رسیدن به سطح ${formatNumber(nextLevel)}`
                    : "پیشرفت سطح کاربری"}
                </p>

              </div>

            </div>

            <div className="shrink-0 text-left">

              <p className="text-sm font-extrabold text-primary">
                {totalXp !== null
                  ? `${formatNumber(totalXp)} XP`
                  : "—"}
              </p>

              <p className="mt-1 text-[10px] text-on-surface-variant">
                مجموع امتیاز
              </p>

            </div>

          </div>

          {/* Level progress */}
          {progressPercent !== null ? (
            <div
              className="h-3 overflow-hidden rounded-full bg-surface-container-highest p-0.5"
              role="progressbar"
              aria-valuenow={Math.round(progressPercent)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="پیشرفت سطح کاربری"
            >

              <div
                className="h-full rounded-full bg-gradient-to-l from-primary to-secondary transition-all duration-700"
                style={{
                  width: `${progressPercent}%`,
                }}
              />

            </div>
          ) : (
            <div className="rounded-lg bg-surface-container-lowest px-3 py-3 text-center text-xs text-on-surface-variant">
              اطلاعات پیشرفت سطح هنوز در دسترس نیست.
            </div>
          )}

          <div className="flex items-center justify-between gap-3 text-xs">

            <span className="font-semibold text-secondary">
              {progressPercent !== null
                ? `${formatNumber(Math.round(progressPercent))}٪ پیشرفت`
                : "پیشرفت سطح"}
            </span>

            <span className="text-on-surface-variant">
              {remainingXp !== null
                ? `${formatNumber(remainingXp)} XP تا سطح بعد`
                : ""}
            </span>

          </div>

        </div>

      </div>

    </section>
  );
}