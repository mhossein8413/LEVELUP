function formatNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("fa-IR").format(number);
}

function StatCard({ title, value, unit, subtitle, icon, tone }) {
  const tones = {
    primary: {
      icon: "bg-primary-fixed text-primary",
      value: "text-primary",
    },
    secondary: {
      icon: "bg-secondary-container text-on-secondary-container",
      value: "text-secondary",
    },
    tertiary: {
      icon: "bg-tertiary-fixed text-on-tertiary-fixed",
      value: "text-tertiary",
    },
    neutral: {
      icon: "bg-surface-container text-on-surface",
      value: "text-on-surface",
    },
  };

  const style = tones[tone] || tones.primary;

  return (
    <article className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-outline-variant/20 bg-white p-4 shadow-sm sm:p-5">
      <div className="min-w-0">
        <p className="text-xs leading-6 text-on-surface-variant">
          {title}
        </p>

        <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
          <span className={`text-2xl font-extrabold sm:text-3xl ${style.value}`}>
            {value}
          </span>
          {unit && (
            <span className="text-xs font-semibold text-on-surface-variant">
              {unit}
            </span>
          )}
        </div>

        <p className="mt-1 text-[10px] leading-5 text-on-surface-variant sm:text-xs">
          {subtitle}
        </p>
      </div>

      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 ${style.icon}`}>
        <span className="material-symbols-outlined text-2xl">{icon}</span>
      </div>
    </article>
  );
}

export default function ProfileStats({
  gamification,
  isLoading = false,
}) {
  const level = gamification?.level || {};
  const streak = gamification?.streak || {};

  const cards = [
    {
      id: "xp",
      title: "مجموع امتیاز تجربه",
      value: isLoading ? "—" : formatNumber(gamification?.total_xp),
      unit: "XP",
      subtitle: "مجموع امتیازهای اعطاشده",
      icon: "bolt",
      tone: "primary",
    },
    {
      id: "level",
      title: "سطح فعلی",
      value: isLoading ? "—" : formatNumber(level.level),
      unit: "سطح",
      subtitle: level.xp_remaining_to_next_level != null
        ? `${formatNumber(level.xp_remaining_to_next_level)} XP تا سطح بعدی`
        : "بر اساس مجموع XP",
      icon: "trending_up",
      tone: "tertiary",
    },
    {
      id: "current-streak",
      title: "استمرار فعلی",
      value: isLoading ? "—" : formatNumber(streak.current_streak),
      unit: "روز",
      subtitle: "تعداد روزهای متوالی فعلی",
      icon: "local_fire_department",
      tone: "secondary",
    },
    {
      id: "longest-streak",
      title: "بهترین رکورد استمرار",
      value: isLoading ? "—" : formatNumber(streak.longest_streak),
      unit: "روز",
      subtitle: "بیشترین زنجیره ثبت‌شده",
      icon: "workspace_premium",
      tone: "neutral",
    },
  ];

  return (
    <section
      aria-label="آمار و دستاوردهای پروفایل"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => (
        <StatCard key={card.id} {...card} />
      ))}
    </section>
  );
}
