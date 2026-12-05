
import { useAuthStore } from "../../stores/authStore";

function DashboardPage() {
  const user = useAuthStore((state) => state.user);

  return (
    <section className="space-y-6">

      <div>
        <h1 className="text-2xl font-bold text-on-surface">
          سلام {user?.username || "قهرمان"}!
        </h1>

        <p className="mt-2 text-on-surface-variant">
          به فضای رشد و پیشرفت خودت خوش آمدی.
        </p>
      </div>

      <div className="rounded-2xl border border-surface-highest bg-white p-6 shadow-sm">

        <div className="mb-4 flex items-center gap-3">
          <span className="material-symbols-outlined text-3xl text-primary">
            dashboard
          </span>

          <h2 className="font-bold text-on-surface">
            داشبورد LEVEL UP
          </h2>
        </div>

        <p className="text-sm leading-7 text-on-surface-variant">
          ورود شما با موفقیت انجام شده است. بخش‌های مختلف داشبورد
          در مراحل بعدی پیاده‌سازی خواهند شد.
        </p>

      </div>

    </section>
  );
}

export default DashboardPage;
