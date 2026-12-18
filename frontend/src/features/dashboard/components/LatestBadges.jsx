
function LatestBadges({ badges, limit = 3 }) {
  const hasData = Array.isArray(badges);
  const visibleBadges = hasData ? badges.slice(0, limit) : [];

  return (
    <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-2xl text-purple-600">
            military_tech
          </span>

          <h2 className="font-bold text-slate-800">
            آخرین نشان‌های دریافت‌شده
          </h2>
        </div>

        <span className="text-xs text-slate-400">
          {hasData ? `${new Intl.NumberFormat("fa-IR").format(visibleBadges.length)} نشان` : " "}
        </span>
      </div>

      {!hasData ? (
        <div className="rounded-xl bg-slate-50 px-4 py-5 text-center">
          <span className="material-symbols-outlined text-3xl text-slate-300">
            workspace_premium
          </span>

          <p className="mt-2 text-sm font-medium text-slate-600">
            اطلاعات نشان‌ها هنوز از سرویس داشبورد دریافت نمی‌شود.
          </p>

          <p className="mt-1 text-xs leading-6 text-slate-400">
            پس از آماده‌شدن API نشان‌ها، دستاوردهای اخیرت اینجا نمایش داده می‌شوند.
          </p>
        </div>
      ) : visibleBadges.length === 0 ? (
        <div className="rounded-xl bg-slate-50 px-4 py-5 text-center">
          <span className="material-symbols-outlined text-3xl text-slate-300">
            military_tech
          </span>

          <p className="mt-2 text-sm font-medium text-slate-600">
            هنوز نشانی دریافت نکرده‌ای.
          </p>

          <p className="mt-1 text-xs text-slate-400">
            با ادامه فعالیت‌هایت می‌توانی نشان‌های جدید کسب کنی.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleBadges.map((badge, index) => {
            const title = badge.title || badge.name || "نشان";
            const description =
              badge.description || badge.requirement_description;

            return (
              <div
                key={badge.id ?? badge.badge_id ?? `${title}-${index}`}
                className="flex items-center gap-3 rounded-xl bg-slate-50/80 p-3 transition-colors hover:bg-slate-100"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
                  <span className="material-symbols-outlined text-2xl">
                    {badge.icon || "military_tech"}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-800">
                    {title}
                  </p>

                  {description && (
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                      {description}
                    </p>
                  )}

                  {badge.unlocked_at_label && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      {badge.unlocked_at_label}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

    </section>
  );
}

export default LatestBadges;
