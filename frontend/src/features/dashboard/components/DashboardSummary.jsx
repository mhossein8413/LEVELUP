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

function formatDuration(seconds) {
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return `${formatNumber(hours)} ساعت و ${formatNumber(minutes)} دقیقه`;
  }

  return `${formatNumber(minutes)} دقیقه`;
}

export default function DashboardSummary({ summary = {} }) {
  const completedGoals = toFiniteNumber(
    summary.daily_goals_reached
  );

  const totalGoals = toFiniteNumber(
    summary.daily_goals_count
  );

  const durationSeconds = toFiniteNumber(
    summary.total_duration_seconds_today
  );

  const xpToday = toFiniteNumber(
    summary.xp_earned_today
  );

  const challengeRank = toFiniteNumber(
    summary.active_challenge_rank
  );

  const challengeTitle =
    summary.active_challenge_title;

  const cards = [
    {
      key: "goals",
      title: "اهداف انجام‌شده امروز",
      icon: "task_alt",
      iconStyle: "bg-secondary-container text-on-secondary-container",
      value:
        totalGoals !== null && totalGoals > 0
          ? `${formatNumber(completedGoals ?? 0)} از ${formatNumber(totalGoals)}`
          : "—",
      description:
        totalGoals === 0
          ? "هنوز هدف روزانه‌ای تعریف نشده است."
          : "تعداد اهداف تکمیل‌شده از اهداف روزانه",
    },

    {
      key: "duration",
      title: "ساعت تمرکز عمیق",
      icon: "schedule",
      iconStyle: "bg-primary-fixed text-on-primary-fixed",
      value:
        durationSeconds !== null
          ? formatDuration(durationSeconds)
          : "—",
      description: "مجموع زمان فعالیت‌های امروز",
    },

    {
      key: "xp",
      title: "امتیاز کسب‌شده امروز",
      icon: "bolt",
      iconStyle: "bg-tertiary-fixed text-on-tertiary-fixed",
      value:
        xpToday !== null
          ? `+${formatNumber(xpToday)} XP`
          : "—",
      description:
        xpToday !== null
          ? "امتیاز فعالیت‌ها و چالش‌های امروز"
          : "اطلاعات امتیاز روزانه هنوز دریافت نشده است.",
    },

    {
      key: "rank",
      title: "رتبه در چالش فعال",
      icon: "military_tech",
      iconStyle: "bg-surface-container-high text-primary",
      value:
        challengeRank !== null && challengeRank > 0
          ? `رتبه ${formatNumber(challengeRank)}`
          : "—",
      description:
        challengeTitle ||
        "اطلاعات رتبه‌بندی چالش هنوز در دسترس نیست.",
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

      {cards.map((card) => (
        <article
          key={card.key}
          className="flex min-w-0 flex-col justify-between rounded-2xl bg-surface-container-lowest p-5 shadow-sm transition-shadow duration-200 hover:shadow-md"
        >

          <div className="flex items-center justify-between gap-3">

            <span className="text-sm font-medium text-on-surface-variant">
              {card.title}
            </span>

            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.iconStyle}`}
            >

              <span className="material-symbols-outlined text-xl">
                {card.icon}
              </span>

            </div>

          </div>

          <div className="mt-5 min-w-0">

            <p className="break-words text-xl font-black text-on-surface sm:text-2xl">
              {card.value}
            </p>

            <p className="mt-2 text-xs leading-5 text-on-surface-variant">
              {card.description}
            </p>

          </div>

        </article>
      ))}

    </section>
  );
}