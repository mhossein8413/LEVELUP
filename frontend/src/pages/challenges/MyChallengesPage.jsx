
import { useMemo, useState } from "react";

import ChallengeCard from "../../features/challenges/components/ChallengeCard";


/* =========================================
   Helpers
========================================= */

function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR").format(value ?? 0);
}

function getChallengeType(challenge) {
  return (
    challenge.challenge_type ||
    challenge.type ||
    ""
  ).toLowerCase();
}

function isFriendlyChallenge(challenge) {
  return (
    challenge.is_friendly === true ||
    getChallengeType(challenge) === "friendly" ||
    getChallengeType(challenge) === "group"
  );
}

function isActiveChallenge(challenge) {
  return [
    "active",
    "in_progress",
  ].includes(challenge.status);
}

function getFilterCount(challenges, filter) {
  if (!Array.isArray(challenges)) return null;

  if (filter === "all") {
    return challenges.length;
  }

  if (filter === "active") {
    return challenges.filter(isActiveChallenge).length;
  }

  if (filter === "completed") {
    return challenges.filter(
      (challenge) => challenge.status === "completed"
    ).length;
  }

  if (filter === "friendly") {
    return challenges.filter(isFriendlyChallenge).length;
  }

  return 0;
}


/* =========================================
   Filter Tabs
========================================= */

const FILTERS = [
  {
    key: "all",
    label: "همه چالش‌ها",
    icon: "apps",
  },
  {
    key: "active",
    label: "در حال رقابت",
    icon: "sports_score",
  },
  {
    key: "completed",
    label: "تکمیل‌شده‌ها",
    icon: "task_alt",
  },
  {
    key: "friendly",
    label: "چالش‌های دوستانه",
    icon: "groups",
  },
];

function ChallengeFilters({
  activeFilter,
  onChange,
  challenges,
}) {
  const hasData = Array.isArray(challenges);

  return (
    <div
      className="flex items-center gap-2 overflow-x-auto pb-2"
      role="group"
      aria-label="فیلتر چالش‌ها"
    >

      {FILTERS.map((filter) => {
        const isSelected = activeFilter === filter.key;

        const count = getFilterCount(
          challenges,
          filter.key
        );

        return (
          <button
            key={filter.key}
            type="button"
            onClick={() => onChange(filter.key)}
            aria-pressed={isSelected}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition-all ${
              isSelected
                ? "bg-primary text-white shadow-sm shadow-primary/20"
                : "bg-white text-on-surface-variant hover:bg-surface-container"
            }`}
          >

            <span className="material-symbols-outlined text-base">
              {filter.icon}
            </span>

            <span>{filter.label}</span>

            <span className={`rounded-full px-2 py-0.5 text-[10px] ${
              isSelected
                ? "bg-white/15 text-white"
                : "bg-surface-container text-on-surface-variant"
            }`}>
              {hasData ? formatNumber(count) : "—"}
            </span>

          </button>
        );
      })}

    </div>
  );
}


/* =========================================
   Empty State
========================================= */

function ChallengesEmptyState({
  connected,
  filter,
}) {
  const title = connected
    ? "چالشی در این دسته وجود ندارد"
    : "اطلاعات چالش‌ها هنوز در دسترس نیست";

  const description = connected
    ? "با شرکت در چالش‌های جدید می‌توانی مسیر پیشرفتت را جذاب‌تر کنی."
    : "سرویس چالش‌ها هنوز به فرانت‌اند متصل نشده است. پس از آماده‌شدن API، چالش‌های واقعی تو در این قسمت نمایش داده خواهند شد.";

  const icon =
    filter === "completed"
      ? "emoji_events"
      : filter === "friendly"
        ? "groups"
        : "flag";

  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant bg-white px-5 py-10 text-center">

      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-fixed text-primary">

        <span className="material-symbols-outlined text-3xl">
          {icon}
        </span>

      </div>

      <h3 className="mt-4 text-base font-bold text-on-surface">
        {title}
      </h3>

      <p className="mx-auto mt-2 max-w-lg text-xs leading-7 text-on-surface-variant">
        {description}
      </p>

    </div>
  );
}


/* =========================================
   Weekly Reward Panel
========================================= */

function WeeklyRewardPanel({ reward }) {
  if (!reward) {
    return (
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-primary to-primary-container p-5 text-white shadow-lg shadow-primary/10 sm:p-6">

        <div className="pointer-events-none absolute -bottom-16 -left-12 h-48 w-48 rounded-full bg-secondary/20 blur-3xl" />

        <div className="relative z-10">

          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">

            <span className="material-symbols-outlined text-base">
              redeem
            </span>

            پاداش چالش‌های هفته

          </div>

          <h3 className="mt-4 text-lg font-extrabold">
            مسیر دریافت پاداش‌های هفتگی
          </h3>

          <p className="mt-2 max-w-lg text-xs leading-7 text-white/75">
            پس از اتصال سرویس پاداش و چالش‌ها، مجموع پاداش‌های قابل دریافت و شرایط کسب آن‌ها در این بخش نمایش داده می‌شود.
          </p>

          <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/10 bg-white/10 p-4">

            <span className="material-symbols-outlined text-4xl text-white/80">
              shield_with_heart
            </span>

            <div className="min-w-0">

              <p className="text-sm font-bold">
                صندوق پاداش هفتگی
              </p>

              <p className="mt-1 text-[11px] text-white/70">
                اطلاعات پاداش هنوز دریافت نشده است.
              </p>

            </div>

          </div>

        </div>

      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-gradient-to-l from-primary to-primary-container p-5 text-white shadow-lg shadow-primary/10">

      <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
        <span className="material-symbols-outlined text-base">
          redeem
        </span>
        پاداش چالش‌های هفته
      </div>

      <h3 className="mt-4 text-lg font-extrabold">
        {reward.title || "پاداش‌های هفتگی"}
      </h3>

      {reward.description && (
        <p className="mt-2 text-xs leading-7 text-white/75">
          {reward.description}
        </p>
      )}

      {reward.total_xp != null && (
        <p className="mt-4 text-2xl font-extrabold">
          {formatNumber(reward.total_xp)} XP
        </p>
      )}

      {reward.requirement && (
        <p className="mt-3 text-xs text-white/80">
          شرط دریافت: {reward.requirement}
        </p>
      )}

    </section>
  );
}


/* =========================================
   Next Challenge Reminder
========================================= */

function NextChallengeReminder({ reminder }) {
  return (
    <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-sm">

      <div>

        <div className="flex items-center justify-between gap-2">

          <span className="inline-flex items-center gap-2 text-xs font-bold text-secondary">

            <span className="material-symbols-outlined text-lg">
              notifications_active
            </span>

            یادآوری چالش بعدی

          </span>

          {reminder?.start_time_label && (
            <span className="text-[10px] text-on-surface-variant">
              {reminder.start_time_label}
            </span>
          )}

        </div>

        {reminder ? (
          <>
            <h3 className="mt-4 text-base font-bold text-on-surface">
              {reminder.title}
            </h3>

            {reminder.description && (
              <p className="mt-2 text-xs leading-7 text-on-surface-variant">
                {reminder.description}
              </p>
            )}
          </>
        ) : (
          <>
            <h3 className="mt-4 text-base font-bold text-on-surface">
              هنوز یادآوری چالشی ثبت نشده است.
            </h3>

            <p className="mt-2 text-xs leading-7 text-on-surface-variant">
              پس از راه‌اندازی یادآوری چالش‌ها، زمان شروع و جزئیات چالش بعدی در این قسمت نمایش داده می‌شود.
            </p>
          </>
        )}

      </div>

      <div className="mt-5 rounded-xl bg-surface-container-low px-3 py-3">

        <div className="flex items-center gap-2 text-xs text-on-surface-variant">

          <span className="material-symbols-outlined text-lg">
            calendar_month
          </span>

          زمان‌بندی چالش‌ها

        </div>

      </div>

    </section>
  );
}


/* =========================================
   Main Page
========================================= */

export default function MyChallengesPage() {
  const [activeFilter, setActiveFilter] = useState("all");

  /*
   * Challenge API has not been implemented yet.
   * Keep null to distinguish unavailable API data
   * from a real empty response [].
   */

  const challenges = null;

  const weeklyReward = null;

  const nextReminder = null;


  const filteredChallenges = useMemo(() => {
    if (!Array.isArray(challenges)) return [];

    return challenges.filter((challenge) => {
      if (activeFilter === "active") {
        return isActiveChallenge(challenge);
      }

      if (activeFilter === "completed") {
        return challenge.status === "completed";
      }

      if (activeFilter === "friendly") {
        return isFriendlyChallenge(challenge);
      }

      return true;
    });
  }, [challenges, activeFilter]);


  const hasChallengeData = Array.isArray(challenges);


  return (
    <div
      dir="rtl"
      className="mx-auto w-full max-w-7xl space-y-8"
    >

      {/* =================================
          Page Header
      ================================= */}

      <section className="flex flex-col justify-between gap-6 md:flex-row md:items-end">

        <div className="max-w-2xl space-y-2">

          <div className="flex items-center gap-2">

            <span className="h-2 w-2 rounded-full bg-secondary" />

            <span className="text-[11px] font-bold tracking-wider text-secondary">
              مرکز عملیات و ممارست
            </span>

          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
            چالش‌های فعال و گروهی من
          </h1>

          <p className="text-sm leading-7 text-on-surface-variant">
            رقابت‌های سالم، دوستانه و هدفمند برای شکست دادن نسخه قبلی خودت!
          </p>

        </div>


        {/* Header actions */}

        <div className="flex flex-wrap items-center gap-2">

          <button
            type="button"
            disabled
            title="صفحه کاوش چالش‌ها در مرحله بعد پیاده‌سازی می‌شود."
            className="inline-flex items-center gap-2 rounded-xl bg-surface-container-low px-4 py-3 text-xs font-bold text-on-surface-variant opacity-70"
          >

            <span className="material-symbols-outlined text-xl">
              explore
            </span>

            کاوش چالش‌های جدید

          </button>

          <button
            type="button"
            disabled
            title="صفحه ایجاد چالش در مرحله بعد پیاده‌سازی می‌شود."
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-xs font-bold text-white shadow-md shadow-primary/20 opacity-70"
          >

            <span className="material-symbols-outlined text-xl">
              add
            </span>

            ایجاد چالش جدید

          </button>

        </div>

      </section>


      {/* =================================
          Filters
      ================================= */}

      <ChallengeFilters
        activeFilter={activeFilter}
        onChange={setActiveFilter}
        challenges={challenges}
      />


      {/* =================================
          Challenges Grid
      ================================= */}

      {hasChallengeData && filteredChallenges.length > 0 ? (

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">

          {filteredChallenges.map((challenge) => (
            <ChallengeCard
              key={challenge.id}
              challenge={challenge}
            />
          ))}

        </section>

      ) : (

        <ChallengesEmptyState
          connected={hasChallengeData}
          filter={activeFilter}
        />

      )}


      {/* =================================
          Rewards and Reminder
      ================================= */}

      <section className="grid grid-cols-1 gap-5 pt-2 lg:grid-cols-3">

        <div className="lg:col-span-2">

          <WeeklyRewardPanel
            reward={weeklyReward}
          />

        </div>

        <NextChallengeReminder
          reminder={nextReminder}
        />

      </section>

    </div>
  );
}
