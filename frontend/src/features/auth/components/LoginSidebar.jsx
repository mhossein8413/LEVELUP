
function LoginSidebar() {
  return (
    <aside className="relative flex w-full flex-col justify-between overflow-hidden rounded-xl bg-surface-high p-6 md:p-10 lg:w-5/12">

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-primary-fixed/30 via-transparent to-secondary-fixed/20" />

      <div className="relative z-10 space-y-5">

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm text-on-surface-variant">
            <span className="h-3 w-3 animate-pulse rounded-full bg-secondary" />
            باشگاه قهرمانان آنلاین
          </span>

          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-primary">
            سطح طلایی
          </span>
        </div>

        <div className="space-y-4 rounded-xl bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-3xl text-secondary">
              local_fire_department
            </span>

            <div>
              <span className="block text-xs text-outline">
                استمرار کاربران فعال
              </span>

              <strong className="text-xl text-on-surface">
                ۱۸ روز پیاپی
              </strong>
            </div>
          </div>

          <div className="h-2.5 overflow-hidden rounded-full bg-surface-highest">
            <div className="h-full w-[78%] rounded-full bg-primary" />
          </div>

          <div className="flex justify-between text-xs text-outline">
            <span>۷۸٪ تا نشان الماس</span>
            <span>هدف: ۲۱ روز</span>
          </div>
        </div>

        <div className="rounded-xl bg-white p-4 shadow-sm">
          <h3 className="font-bold text-on-surface">
            رکورد روزهای پربار
          </h3>

          <p className="mt-3 text-sm leading-7 text-on-surface-variant">
            بیش از ۸,۴۰۰ عادت در ۲۴ ساعت گذشته توسط اعضا تکمیل و ثبت شده است.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-3">
            <div className="rounded-lg bg-surface-low p-3">
              <span className="block text-xs text-outline">
                میانگین تمرکز
              </span>
              <strong className="text-primary">۴.۸ ساعت</strong>
            </div>

            <div className="rounded-lg bg-surface-low p-3">
              <span className="block text-xs text-outline">
                مشارکت گروهی
              </span>
              <strong className="text-secondary">۹۴٪</strong>
            </div>
          </div>
        </div>

      </div>

      <div className="relative z-10 mt-6 space-y-2 rounded-xl bg-primary p-4 text-white">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-secondary-fixed">
            stars
          </span>

          <strong className="text-sm">
            هر روز بهتر از دیروز!
          </strong>
        </div>

        <p className="text-sm leading-7 text-primary-fixed">
          وقتی رشدهای کوچک روزانه را کنار هم بچینید، در پایان سال یک دگرگونی باورنکردنی ساخته‌اید.
        </p>
      </div>

    </aside>
  );
}

export default LoginSidebar;
