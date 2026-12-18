
import { useState } from "react";
import {
  Link,
  useLocation,
  useParams,
} from "react-router-dom";

/* =========================================
   Helpers
========================================= */

function formatNumber(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  return new Intl.NumberFormat("fa-IR").format(value);
}

function formatDateTime(value) {
  if (!value) return "ثبت نشده";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "ثبت نشده";
  }

  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}

function getProgress(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return null;
  }

  return Math.min(100, Math.max(0, number));
}

function getStatusLabel(status) {
  const labels = {
    draft: "پیش‌نویس",
    open: "در انتظار شروع",
    active: "در حال اجرا",
    in_progress: "در حال اجرا",
    completed: "تکمیل‌شده",
    cancelled: "لغوشده",
  };

  return labels[status] || "وضعیت نامشخص";
}

function getDifficultyLabel(level) {
  const labels = {
    easy: "آسان",
    medium: "متوسط",
    advanced: "پیشرفته",
    challenging: "چالش‌برانگیز",
  };

  return labels[level] || "مشخص نشده";
}

function getVisibilityLabel(visibility) {
  const labels = {
    public: "عمومی",
    private: "خصوصی",
    invite_only: "فقط با دعوت",
  };

  return labels[visibility] || "مشخص نشده";
}

/* =========================================
   Reusable Components
========================================= */

function InfoCard({ icon, label, value, color = "primary" }) {
  const colors = {
    primary: "bg-primary-fixed text-primary",
    secondary: "bg-secondary-container/40 text-secondary",
    tertiary: "bg-tertiary-fixed text-tertiary",
    neutral: "bg-surface-container text-on-surface-variant",
  };

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            colors[color] || colors.primary
          }`}
        >
          <span className="material-symbols-outlined text-xl">
            {icon}
          </span>
        </div>

        <div className="min-w-0">
          <p className="text-[11px] text-on-surface-variant">
            {label}
          </p>

          <p className="mt-1 truncate text-sm font-extrabold text-on-surface">
            {value}
          </p>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ icon, children, description }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-xl text-primary">
          {icon}
        </span>

        <h2 className="text-base font-extrabold text-on-surface">
          {children}
        </h2>
      </div>

      {description && (
        <p className="mt-2 text-xs leading-6 text-on-surface-variant">
          {description}
        </p>
      )}
    </div>
  );
}

function EmptyLeaderboard() {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant bg-white px-5 py-10 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-fixed text-primary">
        <span className="material-symbols-outlined text-3xl">
          leaderboard
        </span>
      </div>

      <h3 className="mt-4 text-base font-bold text-on-surface">
        جدول رتبه‌بندی هنوز در دسترس نیست
      </h3>

      <p className="mt-2 max-w-md text-xs leading-7 text-on-surface-variant">
        پس از اتصال سرویس رتبه‌بندی، جایگاه شرکت‌کنندگان،
        امتیازها و میزان پیشرفت آن‌ها در این قسمت نمایش داده می‌شود.
      </p>
    </div>
  );
}

/* =========================================
   Missing Challenge State
========================================= */
function ChallengeUnavailable({
  returnTo = "/challenges",
  returnLabel = "چالش‌های من",
}) {
  return (
    <div
      dir="rtl"
      className="mx-auto flex min-h-[60vh] w-full max-w-3xl flex-col items-center justify-center px-5 text-center"
    >
      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-primary-fixed text-primary">
        <span className="material-symbols-outlined text-4xl">
          flag
        </span>
      </div>

      <h1 className="mt-6 text-xl font-extrabold text-on-surface">
        اطلاعات این چالش در دسترس نیست
      </h1>

      <p className="mt-3 max-w-lg text-sm leading-8 text-on-surface-variant">
        اطلاعات این چالش همراه آدرس صفحه ارسال نشده است.
        در حال حاضر نمایش جزئیات به اطلاعاتی نیاز دارد که از
        صفحات چالش دریافت می‌شوند. دریافت مستقل اطلاعات بر اساس
        شناسه چالش پس از اتصال API فعال خواهد شد.
      </p>

      <Link
        to={returnTo}
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-bold text-white transition-colors hover:bg-primary-container"
      >
        <span className="material-symbols-outlined text-lg">
          arrow_forward
        </span>

        بازگشت به {returnLabel}
      </Link>
    </div>
  );
}

/* =========================================
   Main Page
========================================= */

export default function ChallengeDetailsPage() {
  const { challengeId } = useParams();
const location = useLocation();

const [activeTab, setActiveTab] = useState("overview");

const returnTo =
  location.state?.from === "/challenges/explore"
    ? "/challenges/explore"
    : "/challenges";

const returnLabel =
  returnTo === "/challenges/explore"
    ? "کاوش چالش‌ها"
    : "چالش‌های من";

const challengeFromState =
  location.state?.challenge ?? null;

const challenge =
  challengeFromState &&
  typeof challengeFromState === "object" &&
  (
    challengeFromState.id == null ||
    String(challengeFromState.id) === String(challengeId)
  )
    ? challengeFromState
    : null;

if (!challenge) {
  return (
    <ChallengeUnavailable
      returnTo={returnTo}
      returnLabel={returnLabel}
    />
  );
}


  const progress = getProgress(challenge.progress_percent);

  const category =
    challenge.category?.name ||
    challenge.category_name ||
    (typeof challenge.category === "string"
      ? challenge.category
      : "بدون دسته‌بندی");

  const categoryIcon =
    challenge.category?.icon ||
    challenge.category_icon ||
    "flag";

  const remainingDays =
    challenge.remaining_days ??
    challenge.days_remaining;

  const participantsCount =
    challenge.participants_count;

  const rewardXp =
    challenge.reward_xp;

  const currentDay =
    challenge.current_day;

  const durationDays =
    challenge.duration_days;

  const todayStatus =
    challenge.today_status_label ||
    challenge.today_status;

  const imageUrl =
    challenge.cover_image_url ||
    challenge.image_url;

  const hasDuration =
    currentDay != null &&
    durationDays != null;

  return (
    <div
      dir="rtl"
      className="mx-auto w-full max-w-7xl space-y-6"
    >
      {/* =================================
          Breadcrumb
      ================================= */}

      <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
        <Link
  to={returnTo}
  className="transition-colors hover:text-primary"
>
  {returnLabel}
</Link>

        <span className="material-symbols-outlined text-sm">
          chevron_left
        </span>

        <span className="font-semibold text-on-surface">
          جزئیات چالش
        </span>
      </div>

      {/* =================================
          Challenge Hero
      ================================= */}

      <section className="relative overflow-hidden rounded-3xl bg-white p-5 shadow-sm sm:p-7">
        <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-primary-fixed/50 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-64 w-64 rounded-full bg-secondary-container/30 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={challenge.title || "تصویر چالش"}
                className="h-24 w-24 shrink-0 rounded-2xl bg-surface-container object-cover"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-primary-fixed text-primary">
                <span className="material-symbols-outlined text-4xl">
                  {categoryIcon}
                </span>
              </div>
            )}

            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-primary-fixed px-3 py-1 text-[11px] font-bold text-primary">
                  <span className="material-symbols-outlined text-sm">
                    {categoryIcon}
                  </span>

                  {category}
                </span>

                <span className="rounded-full bg-secondary-container/40 px-3 py-1 text-[11px] font-bold text-secondary">
                  {getStatusLabel(challenge.status)}
                </span>
              </div>

              <h1 className="text-xl font-extrabold leading-9 text-on-surface sm:text-2xl">
                {challenge.title || challenge.name || "چالش بدون عنوان"}
              </h1>

              <p className="max-w-2xl text-sm leading-8 text-on-surface-variant">
                {challenge.description || "توضیحی برای این چالش ثبت نشده است."}
              </p>

              <div className="flex flex-wrap gap-3 text-xs text-on-surface-variant">
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-base">
                    signal_cellular_alt
                  </span>

                  سطح دشواری: {getDifficultyLabel(challenge.difficulty_level)}
                </span>

                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-base">
                    visibility
                  </span>

                  {getVisibilityLabel(challenge.visibility)}
                </span>
              </div>
            </div>
          </div>

          <Link
          to={returnTo}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-surface-container-low px-4 py-3 text-xs font-bold text-primary transition-colors hover:bg-primary-fixed"
        >
          <span className="material-symbols-outlined text-lg">
            arrow_forward
          </span>

          بازگشت به {returnLabel}
        </Link>
        </div>
      </section>

      {/* =================================
          Overview Cards
      ================================= */}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <InfoCard
          icon="group"
          label="تعداد شرکت‌کنندگان"
          value={
            participantsCount != null
              ? `${formatNumber(participantsCount)} نفر`
              : "—"
          }
          color="primary"
        />

        <InfoCard
          icon="bolt"
          label="پاداش تکمیل چالش"
          value={
            rewardXp != null
              ? `${formatNumber(rewardXp)} XP`
              : "—"
          }
          color="tertiary"
        />

        <InfoCard
          icon="schedule"
          label="روزهای باقی‌مانده"
          value={
            remainingDays != null
              ? `${formatNumber(remainingDays)} روز`
              : "—"
          }
          color="secondary"
        />

        <InfoCard
          icon="trending_up"
          label="پیشرفت من"
          value={
            progress !== null
              ? `${formatNumber(progress)}٪`
              : "—"
          }
          color="neutral"
        />
      </section>

      {/* =================================
          Tabs
      ================================= */}

      <div className="flex items-center gap-2 overflow-x-auto rounded-2xl bg-white p-2 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold transition-colors ${
            activeTab === "overview"
              ? "bg-primary text-white"
              : "text-on-surface-variant hover:bg-surface-container-low"
          }`}
        >
          <span className="material-symbols-outlined text-lg">
            space_dashboard
          </span>

          نمای کلی چالش
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("leaderboard")}
          className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold transition-colors ${
            activeTab === "leaderboard"
              ? "bg-primary text-white"
              : "text-on-surface-variant hover:bg-surface-container-low"
          }`}
        >
          <span className="material-symbols-outlined text-lg">
            leaderboard
          </span>

          رتبه‌بندی اختصاصی
        </button>
      </div>

      {/* =================================
          Overview Tab
      ================================= */}

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {/* Progress */}

            <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">
              <SectionTitle
                icon="monitoring"
                description="وضعیت پیشرفت تو در این چالش"
              >
                پیشرفت من
              </SectionTitle>

              <div className="rounded-xl bg-surface-container-low p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-on-surface">
                    میزان پیشرفت
                  </span>

                  <span className="text-sm font-extrabold text-primary">
                    {progress !== null
                      ? `${formatNumber(progress)}٪`
                      : "—"}
                  </span>
                </div>

                <div className="mt-3 h-3 overflow-hidden rounded-full bg-surface-container-high">
                  {progress !== null && (
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-primary to-primary-container transition-all duration-500"
                      style={{ width: `${progress}%` }}
                      role="progressbar"
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    />
                  )}
                </div>

                {hasDuration && (
                  <p className="mt-3 text-[11px] text-on-surface-variant">
                    روز {formatNumber(currentDay)} از{" "}
                    {formatNumber(durationDays)}
                  </p>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-outline-variant/50 p-4">
                  <p className="text-[11px] text-on-surface-variant">
                    وضعیت فعالیت امروز
                  </p>

                  <p className="mt-2 text-sm font-bold text-on-surface">
                    {todayStatus || "اطلاعاتی ثبت نشده"}
                  </p>
                </div>

                <div className="rounded-xl border border-outline-variant/50 p-4">
                  <p className="text-[11px] text-on-surface-variant">
                    پاداش قابل دریافت
                  </p>

                  <p className="mt-2 text-sm font-bold text-primary">
                    {rewardXp != null
                      ? `${formatNumber(rewardXp)} XP`
                      : "—"}
                  </p>
                </div>
              </div>
            </section>

            {/* Timeline */}

            <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">
              <SectionTitle
                icon="calendar_month"
                description="زمان‌بندی ثبت‌شده برای این چالش"
              >
                زمان‌بندی چالش
              </SectionTitle>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-container-low p-4">
                  <span className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
                    <span className="material-symbols-outlined text-lg text-secondary">
                      play_circle
                    </span>

                    تاریخ شروع
                  </span>

                  <span className="text-left text-xs font-bold text-on-surface">
                    {formatDateTime(challenge.start_at)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-container-low p-4">
                  <span className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
                    <span className="material-symbols-outlined text-lg text-primary">
                      event_available
                    </span>

                    مهلت ثبت‌نام
                  </span>

                  <span className="text-left text-xs font-bold text-on-surface">
                    {formatDateTime(challenge.join_deadline)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-container-low p-4">
                  <span className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
                    <span className="material-symbols-outlined text-lg text-error">
                      flag
                    </span>

                    تاریخ پایان
                  </span>

                  <span className="text-left text-xs font-bold text-on-surface">
                    {formatDateTime(challenge.end_at)}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Side Information */}

          <aside className="space-y-5">
            <section className="rounded-2xl bg-white p-5 shadow-sm">
              <SectionTitle icon="info">
                مشخصات چالش
              </SectionTitle>

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-on-surface-variant">
                    سطح دشواری
                  </span>

                  <span className="text-xs font-bold text-on-surface">
                    {getDifficultyLabel(challenge.difficulty_level)}
                  </span>
                </div>

                <div className="h-px bg-surface-container" />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-on-surface-variant">
                    نوع دسترسی
                  </span>

                  <span className="text-xs font-bold text-on-surface">
                    {getVisibilityLabel(challenge.visibility)}
                  </span>
                </div>

                <div className="h-px bg-surface-container" />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-on-surface-variant">
                    ظرفیت شرکت‌کنندگان
                  </span>

                  <span className="text-xs font-bold text-on-surface">
                    {challenge.max_participants != null
                      ? formatNumber(challenge.max_participants)
                      : "بدون محدودیت"}
                  </span>
                </div>

                <div className="h-px bg-surface-container" />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-on-surface-variant">
                    شناسه چالش
                  </span>

                  <span className="max-w-[150px] truncate text-xs font-bold text-on-surface">
                    {challenge.id || challengeId || "—"}
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl bg-gradient-to-bl from-primary to-primary-container p-5 text-white shadow-sm">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-2xl">
                  emoji_events
                </span>

                <h3 className="text-sm font-extrabold">
                  مسیر پیشرفت
                </h3>
              </div>

              <p className="mt-3 text-xs leading-7 text-white/80">
                با استمرار در فعالیت‌های این چالش، پیشرفت خودت
                را دنبال کن و برای کسب پاداش نهایی تلاش کن.
              </p>
            </section>
          </aside>
        </div>
      )}

      {/* =================================
          Leaderboard Tab
      ================================= */}

      {activeTab === "leaderboard" && (
        <section className="space-y-5">
          <div className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <SectionTitle
              icon="leaderboard"
              description="جایگاه و عملکرد شرکت‌کنندگان در همین چالش"
            >
              رتبه‌بندی اختصاصی چالش
            </SectionTitle>

            <EmptyLeaderboard />
          </div>
        </section>
      )}
    </div>
  );
}
