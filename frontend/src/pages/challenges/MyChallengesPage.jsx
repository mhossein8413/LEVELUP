
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ChallengeCard from "../../features/challenges/components/ChallengeCard";

const FILTERS = [
  { id: "all", label: "همه چالش‌ها" },
  { id: "active", label: "فعال" },
  { id: "completed", label: "تکمیل‌شده" },
  { id: "friendly", label: "دوستانه" },
];

export default function MyChallengesPage() {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState("all");

  /*
   * فعلاً API چالش‌ها پیاده‌سازی نشده است.
   * پس از آماده‌شدن API، این مقدار با داده دریافتی از سرور جایگزین می‌شود.
   * از اطلاعات ساختگی برای نمایش چالش‌ها استفاده نمی‌کنیم.
   */
  const challenges = null;

  const filteredChallenges = useMemo(() => {
    if (!Array.isArray(challenges)) return [];

    switch (activeFilter) {
      case "active":
        return challenges.filter(
          (challenge) => challenge.status === "active"
        );

      case "completed":
        return challenges.filter(
          (challenge) => challenge.status === "completed"
        );

      case "friendly":
        return challenges.filter(
          (challenge) =>
            challenge.type === "friendly" ||
            challenge.is_friendly === true ||
            challenge.visibility === "friends"
        );

      default:
        return challenges;
    }
  }, [challenges, activeFilter]);

const openChallengeDetails = (challenge) => {
  if (!challenge?.id) return;

  navigate(`/challenges/${challenge.id}`, {
    state: {
      challenge,
      from: "/challenges",
    },
  });
};

  return (
    <div className="space-y-6" dir="rtl">
      {/* Page Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-gray-500">
            <span>خانه</span>
            <span>/</span>
            <span className="text-[#4648D4]">چالش‌های من</span>
          </div>

          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
            چالش‌های من
          </h1>

          <p className="mt-2 text-sm leading-6 text-gray-500">
            چالش‌های خود را مدیریت کنید، پیشرفتتان را دنبال کنید و برای رسیدن
            به اهداف جدید تلاش کنید.
          </p>
        </div>

        <Link
          to="/challenges/create"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4648D4] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#383ab5]"
        >
          <span className="material-symbols-outlined text-xl">
            add
          </span>
          ایجاد چالش جدید
        </Link>
      </section>

      {/* Weekly Reward and Reminder */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex items-center gap-4 rounded-2xl border border-[#E8E8FF] bg-[#F6F6FF] p-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[#4648D4]">
            <span className="material-symbols-outlined text-3xl">
              workspace_premium
            </span>
          </div>

          <div className="min-w-0">
            <h2 className="font-bold text-gray-900">
              پاداش هفتگی
            </h2>
            <p className="mt-1 text-sm leading-6 text-gray-500">
              اطلاعات پاداش پس از اتصال API چالش‌ها نمایش داده می‌شود.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-[#DDF2E8] bg-[#F1FAF5] p-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[#16865B]">
            <span className="material-symbols-outlined text-3xl">
              notifications_active
            </span>
          </div>

          <div className="min-w-0">
            <h2 className="font-bold text-gray-900">
              یادآوری چالش‌ها
            </h2>
            <p className="mt-1 text-sm leading-6 text-gray-500">
              یادآوری چالش‌های فعال پس از آماده‌شدن API نمایش داده می‌شود.
            </p>
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-gray-900">
              فهرست چالش‌ها
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              چالش‌های خود را بر اساس وضعیت فیلتر کنید.
            </p>
          </div>

          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span className="material-symbols-outlined text-lg">
              tune
            </span>
            فیلترها
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => {
            const isActive = activeFilter === filter.id;

            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveFilter(filter.id)}
                className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-[#4648D4] text-white shadow-sm"
                    : "border border-gray-200 bg-white text-gray-600 hover:border-[#4648D4] hover:text-[#4648D4]"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Challenges List */}
      <section>
        {filteredChallenges.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {filteredChallenges.map((challenge) => (
              <ChallengeCard
                key={challenge.id}
                challenge={challenge}
                onViewDetails={openChallengeDetails}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F1F1FF] text-[#4648D4]">
              <span className="material-symbols-outlined text-4xl">
                emoji_events
              </span>
            </div>

            <h3 className="text-lg font-bold text-gray-900">
              {activeFilter === "all"
                ? "هنوز چالشی برای نمایش وجود ندارد"
                : "چالشی با این فیلتر پیدا نشد"}
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-gray-500">
              {Array.isArray(challenges)
                ? "در حال حاضر چالشی با این وضعیت وجود ندارد. می‌توانید یک چالش جدید ایجاد کنید."
                : "اطلاعات چالش‌ها هنوز به API متصل نشده است. پس از پیاده‌سازی API، چالش‌های شما در این قسمت نمایش داده می‌شوند."}
            </p>

            <Link
              to="/challenges/create"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#4648D4] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#383ab5]"
            >
              <span className="material-symbols-outlined text-xl">
                add
              </span>
              ایجاد چالش جدید
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
