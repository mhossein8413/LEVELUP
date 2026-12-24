import { useMemo, useState } from "react";

import {

  useGamificationSummary,

  useXpTransactions,

} from "../../features/gamification/hooks/useGamification";

import StreakRescueSection from "../../features/gamification/components/StreakRescueSection";
import AchievementBadgesSection from "../../features/gamification/components/AchievementBadgesSection"; 

const TRANSACTION_FILTERS = [

  { id: "all", label: "همه تراکنش‌ها" },

  { id: "activity_reward", label: "پاداش فعالیت‌ها" },

  { id: "streak_bonus", label: "پاداش استمرار" },

];

const TRANSACTION_LABELS = {

  activity_reward: "پاداش فعالیت",

  streak_bonus: "پاداش استمرار",

  challenge_reward: "پاداش چالش",

  challenge_completion: "تکمیل چالش",

  daily_goal_reward: "تکمیل هدف روزانه",

};

const RULE_LABELS = {

  activity_completed: "تکمیل فعالیت تأییدشده",

  daily_streak_bonus: "پاداش استمرار روزانه",

  challenge_completed: "تکمیل چالش",

  daily_goal_completed: "تکمیل هدف روزانه",

};

function Icon({ children, className = "" }) {

  return (

    <span className={`material-symbols-outlined ${className}`}>

      {children}

    </span>

  );

}

function formatNumber(value) {

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {

    return "—";

  }

  return numericValue.toLocaleString("fa-IR");

}

function formatPercent(value) {

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {

    return 0;

  }

  return Math.min(100, Math.max(0, numericValue));

}

function formatDate(value) {

  if (!value) return "تاریخ نامشخص";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {

    return "تاریخ نامشخص";

  }

  return new Intl.DateTimeFormat("fa-IR", {

    year: "numeric",

    month: "short",

    day: "numeric",

  }).format(date);

}

function getTransactionTitle(transaction) {

  return (

    RULE_LABELS[transaction.rule_code] ||

    TRANSACTION_LABELS[transaction.transaction_type] ||

    transaction.description ||

    "تراکنش XP"

  );

}

function getTransactionIcon(transaction) {

  if (transaction.transaction_type === "streak_bonus") {

    return "local_fire_department";

  }

  if (

    transaction.transaction_type === "challenge_reward" ||

    transaction.transaction_type === "challenge_completion"

  ) {

    return "flag";

  }

  return "bolt";

}

function getStatusLabel(status) {

  const labels = {

    awarded: "اعطا شده",

    pending: "در انتظار",

    rejected: "رد شده",

    cancelled: "لغو شده",

  };

  return labels[status] || status || "نامشخص";

}

function StatusPill({ children }) {

  return (

    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container px-3 py-1 text-xs font-medium text-on-surface-variant">

      <span className="h-1.5 w-1.5 rounded-full bg-outline" />

      {children}

    </span>

  );

}

function SectionHeading({ title, description, icon }) {

  return (

    <div>

      <div className="flex items-center gap-2">

        <span className="h-6 w-1.5 rounded-full bg-primary" />

        <h2 className="text-lg font-bold text-on-surface">

          {title}

        </h2>

      </div>

      {description && (

        <p className="mt-1 text-sm leading-6 text-on-surface-variant">

          {description}

        </p>

      )}

    </div>

  );

}

function SummaryMetric({

  icon,

  label,

  value,

  description,

  tone = "primary",

}) {

  const tones = {

    primary: "bg-primary-fixed text-primary",

    secondary: "bg-secondary-container text-on-secondary-container",

    tertiary: "bg-tertiary-fixed text-on-tertiary-fixed",

  };

  return (

    <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">

      <div

        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}

      >

        <Icon className="text-2xl">{icon}</Icon>

      </div>

      <div className="min-w-0">

        <p className="text-xs text-on-surface-variant">

          {label}

        </p>

        <p className="mt-1 text-xl font-extrabold text-on-surface">

          {value}

        </p>

        {description && (

          <p className="mt-1 text-xs text-on-surface-variant">

            {description}

          </p>

        )}

      </div>

    </div>

  );

}

function SummaryError({ onRetry }) {

  return (

    <div

      role="alert"

      className="rounded-2xl border border-error/15 bg-error-container/30 p-5"

    >

      <div className="flex items-start gap-3">

        <Icon className="text-2xl text-error">error_outline</Icon>

        <div className="flex-1">

          <h3 className="font-bold text-on-surface">

            دریافت اطلاعات گیمیفیکیشن ناموفق بود

          </h3>

          <p className="mt-1 text-sm leading-7 text-on-surface-variant">

            اطلاعات XP، سطح و زنجیره استمرار در حال حاضر دریافت نشده‌اند.

            اتصال و دسترسی API را بررسی کن.

          </p>

          <button

            type="button"

            onClick={onRetry}

            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-primary shadow-sm transition hover:bg-primary-fixed"

          >

            <Icon className="text-lg">refresh</Icon>

            تلاش دوباره

          </button>

        </div>

      </div>

    </div>

  );

}

function LevelProgressCard({ levelData, isLoading }) {

  const level = Number(levelData?.level);

  const progress = formatPercent(levelData?.progress_percent);

  const currentXp = levelData?.xp_in_current_level;

  const requiredXp = levelData?.xp_required_for_next_level;

  const remainingXp = levelData?.xp_remaining_to_next_level;

  return (

    <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">

        <div className="flex items-center gap-3">

          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-tertiary text-white shadow-sm">

            <Icon className="text-3xl">military_tech</Icon>

          </div>

          <div>

            <p className="text-xs font-semibold text-primary">

              پیشرفت سطح کاربری

            </p>

            <h3 className="mt-1 text-lg font-extrabold text-on-surface">

              {isLoading

                ? "در حال دریافت..."

                : Number.isFinite(level) && level > 0

                  ? `سطح ${formatNumber(level)}`

                  : "سطح نامشخص"}

            </h3>

          </div>

        </div>

        <StatusPill>

          محاسبه‌شده از XP واقعی

        </StatusPill>

      </div>

      <div className="mt-6 space-y-3">

        <div className="flex items-center justify-between gap-3 text-sm">

          <span className="font-semibold text-on-surface-variant">

            پیشرفت تا سطح بعدی

          </span>

          <span className="font-extrabold text-primary">

            {isLoading ? "—" : `${formatNumber(progress)}٪`}

          </span>

        </div>

        <div

          className="h-3 overflow-hidden rounded-full bg-surface-container-high"

          role="progressbar"

          aria-label="پیشرفت تا سطح بعدی"

          aria-valuemin={0}

          aria-valuemax={100}

          aria-valuenow={progress}

        >

          <div

            className="h-full rounded-full bg-gradient-to-l from-primary to-tertiary transition-all duration-700"

            style={{ width: `${isLoading ? 0 : progress}%` }}

          />

        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">

          <span>

            XP این سطح:{" "}

            {isLoading ? "—" : formatNumber(currentXp)}

            {requiredXp != null

              ? ` از ${formatNumber(requiredXp)}`

              : ""}

          </span>

          <span>

            XP باقی‌مانده:{" "}

            {isLoading ? "—" : formatNumber(remainingXp)}

          </span>

        </div>

      </div>

    </section>

  );

}

function BadgesUnavailableSection() {

  return (

    <section className="space-y-4">

      <SectionHeading

        title="نشان‌ها و دستاوردها"

        description="نشان‌های کسب‌شده و مسیر باز کردن نشان‌های جدید در این بخش قرار می‌گیرند."

        icon="military_tech"

      />

      <div className="rounded-2xl border border-dashed border-outline/30 bg-white px-5 py-10 text-center shadow-sm">

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-fixed text-primary">

          <Icon className="text-3xl">workspace_premium</Icon>

        </div>

        <h3 className="mt-4 text-base font-bold text-on-surface">

          گنجینه نشان‌ها هنوز متصل نشده است

        </h3>

        <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-on-surface-variant">

          برای نمایش نشان‌های بازشده، نشان‌های قفل‌شده، شرایط دریافت و

          پیشرفت هر نشان، سرویس اختصاصی دستاوردها لازم است. در نسخه فعلی

          بک‌اند چنین سرویسی وجود ندارد؛ بنابراین نشان یا درصد پیشرفت

          نمونه نمایش داده نمی‌شود.

        </p>

        <div className="mt-5 flex flex-wrap justify-center gap-2">

          <StatusPill>

            فهرست نشان‌ها: در دسترس نیست

          </StatusPill>

          <StatusPill>

            پیشرفت نشان‌ها: در دسترس نیست

          </StatusPill>

        </div>

      </div>

    </section>

  );

}

function TransactionFilters({ value, onChange }) {

  return (

    <div className="flex gap-2 overflow-x-auto pb-1">

      {TRANSACTION_FILTERS.map((filter) => {

        const active = value === filter.id;

        return (

          <button

            key={filter.id}

            type="button"

            aria-pressed={active}

            onClick={() => onChange(filter.id)}

            className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${

              active

                ? "bg-primary text-white shadow-sm"

                : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"

            }`}

          >

            {filter.label}

          </button>

        );

      })}

    </div>

  );

}

function TransactionRow({ transaction }) {

  const amount = Number(transaction.amount);

  const isPositive = Number.isFinite(amount) && amount > 0;

  return (

    <article className="flex flex-col gap-3 rounded-xl bg-surface-container-low/70 p-4 sm:flex-row sm:items-center sm:justify-between">

      <div className="flex min-w-0 items-center gap-3">

        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-primary">

          <Icon className="text-xl">

            {getTransactionIcon(transaction)}

          </Icon>

        </div>

        <div className="min-w-0">

          <h3 className="truncate text-sm font-bold text-on-surface">

            {getTransactionTitle(transaction)}

          </h3>

          {transaction.description &&

            transaction.description !== getTransactionTitle(transaction) && (

              <p className="mt-1 text-xs leading-6 text-on-surface-variant">

                {transaction.description}

              </p>

            )}

          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">

            <span>

              {formatDate(

                transaction.created_at || transaction.source_date

              )}

            </span>

            <span aria-hidden="true">•</span>

            <span>

              {getStatusLabel(transaction.status)}

            </span>

          </div>

        </div>

      </div>

      <div

        className={`shrink-0 text-left text-sm font-extrabold ${

          isPositive ? "text-secondary" : "text-on-surface"

        }`}

        dir="ltr"

      >

        {Number.isFinite(amount)

          ? `${amount > 0 ? "+" : ""}${formatNumber(amount)} XP`

          : "—"}

      </div>

    </article>

  );

}

function TransactionsError({ onRetry }) {

  return (

    <div

      role="alert"

      className="rounded-xl bg-error-container/30 p-4"

    >

      <div className="flex items-start gap-3">

        <Icon className="text-xl text-error">error_outline</Icon>

        <div>

          <p className="text-sm font-bold text-on-surface">

            دریافت تاریخچه XP ناموفق بود

          </p>

          <p className="mt-1 text-xs leading-6 text-on-surface-variant">

            خلاصه سطح و XP ممکن است در دسترس باشد، اما تاریخچه تراکنش‌ها

            دریافت نشده است.

          </p>

          <button

            type="button"

            onClick={onRetry}

            className="mt-2 text-xs font-bold text-primary hover:underline"

          >

            تلاش دوباره

          </button>

        </div>

      </div>

    </div>

  );

}

function TransactionsSection() {

  const [activeFilter, setActiveFilter] = useState("all");

  const {

    data,

    isLoading,

    isError,

    refetch,

    isFetching,

  } = useXpTransactions(20);

  const transactions = data?.transactions || [];

  const filteredTransactions = useMemo(() => {

    if (activeFilter === "all") {

      return transactions;

    }

    return transactions.filter(

      (transaction) =>

        transaction.transaction_type === activeFilter

    );

  }, [activeFilter, transactions]);

  return (

    <section className="space-y-4">

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">

        <SectionHeading

          title="تاریخچه امتیازهای XP"

          description="آخرین تراکنش‌های ثبت‌شده برای حساب کاربری شما."

          icon="history"

        />

        <button

          type="button"

          onClick={() => refetch()}

          disabled={isFetching}

          className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface-variant transition hover:bg-surface-container-high disabled:opacity-50 sm:self-auto"

        >

          <Icon className="text-lg">refresh</Icon>

          به‌روزرسانی

        </button>

      </div>

      <TransactionFilters

        value={activeFilter}

        onChange={setActiveFilter}

      />

      {isError ? (

        <TransactionsError onRetry={() => refetch()} />

      ) : isLoading ? (

        <div className="space-y-3">

          {[1, 2, 3].map((item) => (

            <div

              key={item}

              className="h-20 animate-pulse rounded-xl bg-surface-container"

            />

          ))}

        </div>

      ) : filteredTransactions.length > 0 ? (

        <div className="space-y-3">

          <div className="text-xs text-on-surface-variant">

            نمایش{" "}

            {formatNumber(filteredTransactions.length)}{" "}

            تراکنش از آخرین سوابق دریافتی

          </div>

          {filteredTransactions.map((transaction) => (

            <TransactionRow

              key={transaction.id}

              transaction={transaction}

            />

          ))}

        </div>

      ) : (

        <div className="rounded-2xl border border-dashed border-outline/30 bg-white px-5 py-10 text-center">

          <Icon className="text-3xl text-outline">

            receipt_long

          </Icon>

          <h3 className="mt-3 text-sm font-bold text-on-surface">

            تراکنشی برای نمایش وجود ندارد

          </h3>

          <p className="mt-2 text-xs leading-6 text-on-surface-variant">

            {activeFilter === "all"

              ? "هنوز تراکنش XP برای حساب شما ثبت نشده است."

              : "در سوابق دریافتی تراکنشی با این نوع وجود ندارد."}

          </p>

        </div>

      )}

      <p className="text-xs leading-6 text-on-surface-variant">

        در حال حاضر حداکثر ۲۰ تراکنش آخر از سرور دریافت می‌شود.

      </p>

    </section>

  );

}

function AchievementsPage() {

  const {

    data: gamification,

    isLoading,

    isError,

    refetch,

  } = useGamificationSummary();

  const levelData = gamification?.level;

  const streakData = gamification?.streak;

  return (

    <div dir="rtl" className="space-y-6">

      <section className="relative overflow-hidden rounded-2xl bg-white p-5 shadow-sm sm:p-7">

        <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-primary-fixed/40 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-20 -right-20 h-64 w-64 rounded-full bg-secondary-container/30 blur-3xl" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">

          <div className="flex items-start gap-4">

            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-tertiary text-white shadow-md">

              <Icon className="text-4xl">military_tech</Icon>

            </div>

            <div className="min-w-0">

              <div className="mb-2 flex flex-wrap items-center gap-2">

                <span className="rounded-full bg-primary-fixed px-3 py-1 text-xs font-bold text-primary">

                  تالار افتخارات کاربری

                </span>

                <StatusPill>

                  اطلاعات XP متصل است

                </StatusPill>

              </div>

              <h1 className="text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl">

                دستاوردها و مسیر پیشرفت

              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-7 text-on-surface-variant">

                امتیازها، سطح و استمرار فعالیت خود را دنبال کن. گنجینه

                نشان‌ها پس از آماده شدن سرویس اختصاصی به این صفحه اضافه

                خواهد شد.

              </p>

            </div>

          </div>

          <button

            type="button"

            onClick={() => refetch()}

            disabled={isLoading}

            className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition hover:bg-primary-container disabled:opacity-50 lg:self-center"

          >

            <Icon className="text-lg">refresh</Icon>

            به‌روزرسانی اطلاعات

          </button>

        </div>

      </section>

      {isError && (

        <SummaryError onRetry={() => refetch()} />

      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

        <SummaryMetric

          icon="bolt"

          label="مجموع امتیاز تجربه"

          value={

            isLoading

              ? "—"

              : formatNumber(gamification?.total_xp)

          }

          description="بر اساس تراکنش‌های اعطاشده"

          tone="primary"

        />

        <SummaryMetric

          icon="local_fire_department"

          label="زنجیره فعلی استمرار"

          value={

            isLoading

              ? "—"

              : `${formatNumber(streakData?.current_streak)} روز`

          }

          description="روزهای متوالی فعالیت"

          tone="secondary"

        />

        <SummaryMetric

          icon="trending_up"

          label="بیشترین زنجیره استمرار"

          value={

            isLoading

              ? "—"

              : `${formatNumber(streakData?.longest_streak)} روز`

          }

          description="بهترین رکورد ثبت‌شده"

          tone="tertiary"

        />

      </section>

      <LevelProgressCard

        levelData={levelData}

        isLoading={isLoading}

      />

      <AchievementBadgesSection />

      <StreakRescueSection />

      <TransactionsSection />

      <div className="flex items-start gap-3 rounded-xl bg-surface-container-low p-4">

        <Icon className="mt-0.5 shrink-0 text-xl text-secondary">

          verified_user

        </Icon>

        <p className="text-xs leading-7 text-on-surface-variant">

          اطلاعات XP و استمرار از سرور دریافت می‌شوند. نمایش، دریافت و

          انتخاب نشان‌ها برای پروفایل پس از تکمیل سرویس دستاوردها و نشان‌ها

          فعال خواهد شد.

        </p>

      </div>

    </div>

  );

}

export default AchievementsPage;
