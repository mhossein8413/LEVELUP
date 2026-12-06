
function RegisterSidebar() {
  return (
    <aside className="relative flex w-full flex-col gap-5 overflow-hidden rounded-xl bg-white p-6 shadow-lg lg:w-5/12">

      <div className="pointer-events-none absolute -left-16 -top-16 h-44 w-44 rounded-full bg-secondary/20 blur-3xl" />

      <div className="relative z-10 flex items-center justify-between">
        <span className="flex items-center gap-2 rounded-full bg-secondary-fixed px-3 py-2 text-sm font-semibold text-secondary">
          <span className="material-symbols-outlined">
            local_fire_department
          </span>
          اجتماع پیشروان
        </span>

        <span className="text-xs font-medium text-tertiary">
          فصل رشد
        </span>
      </div>

      <div className="relative z-10 space-y-3">
        <h2 className="text-2xl font-bold leading-relaxed text-on-surface">
          به جمع همراهان رشد فردی بپیوند!
        </h2>

        <p className="text-sm leading-7 text-on-surface-variant">
          اینجا فقط یک چک‌لیست روزانه نیست؛ یک مسیر جذاب برای
          ساخت عادت‌های پایدار و رقابت دوستانه است.
        </p>
      </div>

      <div className="relative z-10 rounded-xl bg-surface-low p-5">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-sm font-bold text-on-surface">
            چالش نخستین روز شما
          </span>

          <span className="rounded-md bg-tertiary-fixed px-2 py-1 text-xs font-bold text-tertiary">
            +۵۰ XP
          </span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-surface-highest">
          <div className="h-full w-3/4 rounded-full bg-gradient-to-l from-secondary to-primary" />
        </div>

        <div className="mt-3 flex justify-between text-xs text-outline">
          <span>شروع مسیر رشد</span>
          <span>۷۵٪</span>
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-primary-fixed/50 p-4 text-center">
          <span className="material-symbols-outlined text-3xl text-primary">
            emoji_events
          </span>

          <strong className="mt-2 block text-sm text-on-surface">
            رقابت دوستانه
          </strong>

          <span className="mt-1 block text-xs text-outline">
            پیشرفت در کنار دیگران
          </span>
        </div>

        <div className="rounded-xl bg-secondary-fixed/40 p-4 text-center">
          <span className="material-symbols-outlined text-3xl text-secondary">
            trending_up
          </span>

          <strong className="mt-2 block text-sm text-on-surface">
            رشد روزانه
          </strong>

          <span className="mt-1 block text-xs text-outline">
            عادت‌های ماندگار
          </span>
        </div>
      </div>

      <div className="relative z-10 rounded-xl bg-primary p-4 text-white">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-secondary-fixed">
            stars
          </span>

          <strong className="text-sm">
            امروز نقطه شروع توست!
          </strong>
        </div>

        <p className="mt-2 text-sm leading-7 text-primary-fixed">
          قدم‌های کوچک امروز، موفقیت‌های بزرگ فردا را می‌سازند.
        </p>
      </div>

    </aside>
  );
}

export default RegisterSidebar;
