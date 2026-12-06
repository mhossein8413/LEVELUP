
const stats = [
  {
    id: "experience",
    title: "کل امتیاز تجربه",
    value: "۴,۲۵۰",
    unit: "XP",
    subtitle: "+۳۲۰ XP این هفته",
    icon: "bolt",
    color: "text-primary",
    iconBackground: "bg-primary-fixed",
    subtitleColor: "text-secondary",
  },
  {
    id: "streak",
    title: "زنجیره مداومت",
    value: "۱۸",
    unit: "روز",
    subtitle: "رکورد شخصی: ۲۴ روز",
    icon: "local_fire_department",
    color: "text-secondary",
    iconBackground: "bg-secondary-container",
    subtitleColor: "text-on-surface-variant",
  },
  {
    id: "adherence",
    title: "نرخ پایبندی به عادات",
    value: "۹۴",
    unit: "%",
    subtitle: "در ۳۰ روز اخیر",
    icon: "track_changes",
    color: "text-tertiary",
    iconBackground: "bg-tertiary-fixed",
    subtitleColor: "text-on-surface-variant",
  },
  {
    id: "challenges",
    title: "چالش‌های موفق",
    value: "۱۲",
    unit: "مأموریت",
    subtitle: "۲ مورد در جریان",
    icon: "military_tech",
    color: "text-on-surface",
    iconBackground: "bg-surface-container",
    subtitleColor: "text-on-surface-variant",
  },
];

function ProfileStats() {
  return (
    <section
      aria-label="آمار و دستاوردهای پروفایل"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      {stats.map((stat) => (
        <div
          key={stat.id}
          className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-white p-4 shadow-sm sm:p-5"
        >
          <div className="flex min-w-0 flex-col">
            <span className="text-xs leading-6 text-on-surface-variant">
              {stat.title}
            </span>

            <div className="mt-1 flex items-baseline gap-1">
              <span
                className={`text-2xl font-extrabold sm:text-3xl ${stat.color}`}
              >
                {stat.value}
              </span>

              <span className="text-xs font-semibold text-on-surface-variant">
                {stat.unit}
              </span>
            </div>

            <span
              className={`mt-1 text-[10px] leading-5 sm:text-xs ${stat.subtitleColor}`}
            >
              {stat.subtitle}
            </span>
          </div>

          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 ${stat.iconBackground}`}
          >
            <span className={`material-symbols-outlined text-2xl ${stat.color}`}>
              {stat.icon}
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}

export default ProfileStats;
