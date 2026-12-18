
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

/*
 * Preview-only records.
 * These records are for UI development and are not real challenges.
 * Replace them with API data when the challenge endpoints are ready.
 */

const PREVIEW_CHALLENGES = [
  {
    id: "preview-reading",
    title: "چالش ۳۰ روزه مطالعه کتاب غیرداستانی",
    description:
      "مطالعه روزانه ۲۰ صفحه به همراه یادداشت‌برداری یک نکته کلیدی در ژورنال شخصی.",
    categoryId: "reading",
    category: "کتاب‌خوانی",
    categoryIcon: "menu_book",
    durationDays: 30,
    difficulty: "medium",
    challengeType: "public",
    extraReward: "نشان افتخار مطالعه",
    featured: true,
  },
  {
    id: "preview-morning",
    title: "ماراتن سحرخیزی ۵:۳۰ صبح",
    description:
      "بیداری پیش از طلوع خورشید، دوری از گوشی در ابتدای روز و ثبت منظم ساعت بیداری.",
    categoryId: "routine",
    category: "سحرخیزی و نظم",
    categoryIcon: "wb_twilight",
    durationDays: 21,
    difficulty: "challenging",
    challengeType: "friends",
    extraReward: "نشان استمرار صبحگاهی",
    featured: true,
  },
  {
    id: "preview-digital",
    title: "کاهش اسکرین‌تایم و ترک اینستاگرام",
    description:
      "کنترل زمان استفاده از گوشی، کاهش اسکرول بی‌هدف و بازگرداندن تمرکز به فعالیت‌های مهم.",
    categoryId: "digital",
    category: "سم‌زدایی دیجیتال",
    categoryIcon: "phonelink_erase",
    durationDays: 14,
    difficulty: "medium",
    challengeType: "public",
    extraReward: "نشان تمرکز دیجیتال",
    featured: true,
  },
  {
    id: "preview-walking",
    title: "هر روز ۱۰,۰۰۰ قدم پیاده‌روی سالم",
    description:
      "ایجاد تحرک روزانه و افزایش فعالیت بدنی با پیاده‌روی منظم.",
    categoryId: "health",
    category: "سلامت و ورزش",
    categoryIcon: "directions_walk",
    durationDays: 30,
    difficulty: "easy",
    challengeType: "public",
    extraReward: "نشان فعالیت بدنی",
    featured: false,
  },
  {
    id: "preview-coding",
    title: "یک ساعت کدنویسی عمیق",
    description:
      "تمرین روزانه برنامه‌نویسی بدون پیام‌رسان‌ها، جلسات موازی یا عوامل حواس‌پرتی.",
    categoryId: "learning",
    category: "درس و یادگیری",
    categoryIcon: "terminal",
    durationDays: 14,
    difficulty: "challenging",
    challengeType: "individual",
    extraReward: "نشان تمرکز عمیق",
    featured: false,
  },
  {
    id: "preview-journal",
    title: "ژورنال شکرگزاری و تفکر شبانه",
    description:
      "ثبت اتفاقات مثبت روز و یک نکته آموخته‌شده پیش از خواب.",
    categoryId: "growth",
    category: "رشد فردی",
    categoryIcon: "edit_note",
    durationDays: 7,
    difficulty: "easy",
    challengeType: "friends",
    extraReward: "نشان رشد فردی",
    featured: false,
  },
];

const CATEGORIES = [
  { id: "all", label: "همه دسته‌ها", icon: "apps" },
  { id: "learning", label: "درس و یادگیری", icon: "school" },
  { id: "health", label: "سلامت و ورزش", icon: "fitness_center" },
  { id: "routine", label: "سحرخیزی و نظم", icon: "wb_twilight" },
  { id: "digital", label: "سم‌زدایی دیجیتال", icon: "phonelink_erase" },
  { id: "reading", label: "کتاب‌خوانی", icon: "menu_book" },
  { id: "growth", label: "رشد فردی", icon: "self_improvement" },
];

const DIFFICULTIES = [
  { id: "all", label: "همه" },
  { id: "easy", label: "آسان" },
  { id: "medium", label: "متوسط" },
  { id: "challenging", label: "چالشی" },
];

const DURATIONS = [
  { id: "all", label: "همه" },
  { id: "7", label: "۷ روز" },
  { id: "14", label: "۱۴ روز" },
  { id: "30", label: "۳۰ روز" },
];

const CHALLENGE_TYPES = [
  { id: "all", label: "همه" },
  { id: "public", label: "عمومی" },
  { id: "friends", label: "گروهی دوستانه" },
  { id: "individual", label: "تک‌نفره" },
];

const SORT_OPTIONS = [
  { id: "featured", label: "پیشنهادی" },
  { id: "shortest", label: "کوتاه‌ترین مدت" },
  { id: "longest", label: "طولانی‌ترین مدت" },
];

const DIFFICULTY_LABELS = {
  easy: "آسان",
  medium: "متوسط",
  advanced: "پیشرفته",
  challenging: "چالشی",
};

const TYPE_LABELS = {
  public: "عمومی",
  friends: "گروهی دوستانه",
  individual: "تک‌نفره",
};

const numberFormatter = new Intl.NumberFormat("fa-IR");

function formatNumber(value) {
  return numberFormatter.format(value);
}

function getDurationLabel(days) {
  return `${formatNumber(days)} روزه`;
}

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک");
}

/* =========================================
   Preview Metric
========================================= */

function PreviewMetric({ icon, label, color }) {
  const colorClasses = {
    green: "bg-secondary-container text-on-secondary-container",
    purple: "bg-primary-fixed text-on-primary-fixed",
    violet: "bg-tertiary-fixed text-on-tertiary-fixed",
    neutral: "bg-surface-container text-on-surface",
  };

  return (
    <div className="flex min-w-0 items-center gap-3">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          colorClasses[color] || colorClasses.purple
        }`}
      >
        <span className="material-symbols-outlined text-xl">
          {icon}
        </span>
      </div>

      <div className="min-w-0">
        <p className="text-xl font-extrabold text-on-surface">
          —
        </p>

        <p className="mt-1 text-[11px] leading-5 text-on-surface-variant">
          {label}
        </p>
      </div>
    </div>
  );
}

/* =========================================
   Challenge Card
========================================= */

function ChallengeCard({
  challenge,
  saved,
  featured = false,
  onToggleSave,
  onViewDetails,
  onJoin,
}) {
  const difficultyLabel =
    DIFFICULTY_LABELS[challenge.difficulty] || "مشخص نشده";

  const difficultyColor =
    challenge.difficulty === "easy"
      ? "bg-secondary-container text-on-secondary-container"
      : challenge.difficulty === "challenging"
        ? "bg-error-container text-on-error-container"
        : "bg-tertiary-fixed text-on-tertiary-fixed-variant";

  return (
    <article
      className={`group flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${
        featured ? "border border-primary/10" : "border border-outline-variant/20"
      }`}
    >
      <div className="space-y-4">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-primary">
              <span className="material-symbols-outlined text-2xl">
                {challenge.categoryIcon}
              </span>
            </div>

            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-primary">
                {challenge.category}
              </p>

              <p className="mt-1 text-[11px] text-on-surface-variant">
                {getDurationLabel(challenge.durationDays)}
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-full bg-surface-container px-2 py-1 text-[10px] font-semibold text-on-surface-variant">
            نمونه طراحی
          </span>
        </div>

        {/* Title and Description */}
        <div>
          <h3 className="text-base font-extrabold leading-7 text-on-surface transition-colors group-hover:text-primary">
            {challenge.title}
          </h3>

          <p className="mt-2 line-clamp-3 text-xs leading-7 text-on-surface-variant">
            {challenge.description}
          </p>
        </div>

        {/* Metadata */}
        <div className="flex flex-wrap gap-2">
          <span
            className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${difficultyColor}`}
          >
            سختی: {difficultyLabel}
          </span>

          <span className="rounded-lg bg-surface-container-low px-3 py-1.5 text-[11px] font-semibold text-on-surface-variant">
            {TYPE_LABELS[challenge.challengeType]}
          </span>
        </div>

        {/* Reward Placeholder */}
        <div className="space-y-2 rounded-xl bg-surface-container-low p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
              <span className="material-symbols-outlined text-base text-tertiary">
                workspace_premium
              </span>
              پاداش تکمیلی
            </span>

            <span className="text-[11px] font-semibold text-on-surface">
              {challenge.extraReward}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-outline-variant/30 pt-2">
            <span className="text-[11px] text-on-surface-variant">
              اطلاعات شرکت‌کنندگان
            </span>

            <span className="text-[11px] font-semibold text-on-surface-variant">
              پس از اتصال سرویس
            </span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-4 flex gap-2 border-t border-outline-variant/20 pt-4">
        <button
          type="button"
          onClick={() => onJoin(challenge)}
          className="flex-1 rounded-xl bg-primary px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-primary-container"
        >
          پیوستن به چالش
        </button>

        <button
          type="button"
          onClick={() => onViewDetails(challenge)}
          title="مشاهده جزئیات"
          aria-label={`مشاهده جزئیات ${challenge.title}`}
          className="rounded-xl bg-surface-container-low px-3 py-2.5 text-primary transition-colors hover:bg-primary-fixed"
        >
          <span className="material-symbols-outlined text-lg">
            arrow_back
          </span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(challenge.id)}
          title={saved ? "حذف از ذخیره‌شده‌ها" : "ذخیره چالش"}
          aria-label={saved ? "حذف از ذخیره‌شده‌ها" : "ذخیره چالش"}
          aria-pressed={saved}
          className={`rounded-xl px-3 py-2.5 transition-colors ${
            saved
              ? "bg-primary-fixed text-primary"
              : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
          }`}
        >
          <span className="material-symbols-outlined text-lg">
            {saved ? "bookmark_added" : "bookmark_border"}
          </span>
        </button>
      </div>
    </article>
  );
}

/* =========================================
   Filter Group
========================================= */

function FilterGroup({
  label,
  value,
  options,
  onChange,
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl bg-surface-container-low/70 p-3 sm:flex-row sm:items-center">
      <span className="shrink-0 text-[11px] font-semibold text-on-surface-variant">
        {label}
      </span>

      <div className="flex min-w-0 flex-1 flex-wrap gap-1">
        {options.map((option) => {
          const active = value === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(option.id)}
              aria-pressed={active}
              className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                active
                  ? "bg-white text-primary shadow-sm"
                  : "text-on-surface-variant hover:bg-white/70 hover:text-on-surface"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================
   Join Preview Modal
========================================= */

function JoinPreviewModal({ challenge, onClose }) {
  if (!challenge) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-preview-title"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-fixed text-primary">
            <span className="material-symbols-outlined text-2xl">
              group_add
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className="rounded-lg p-2 text-on-surface-variant transition hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>
        </div>

        <h2
          id="join-preview-title"
          className="mt-5 text-lg font-extrabold text-on-surface"
        >
          پیوستن به چالش
        </h2>

        <p className="mt-2 text-sm font-bold text-primary">
          {challenge.title}
        </p>

        <div className="mt-4 rounded-xl border border-primary/15 bg-primary-fixed/40 p-4">
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-lg text-primary">
              info
            </span>

            <p className="text-xs leading-7 text-on-surface-variant">
              این صفحه در حال حاضر در حالت پیش‌نمایش فرانت‌اند است.
              درخواست عضویت تا زمان آماده‌شدن سرویس مربوطه ارسال نمی‌شود.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition hover:bg-primary-container"
        >
          متوجه شدم
        </button>
      </section>
    </div>
  );
}

/* =========================================
   Main Page
========================================= */

export default function ExploreChallengesPage() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [duration, setDuration] = useState("all");
  const [challengeType, setChallengeType] = useState("all");
  const [sortBy, setSortBy] = useState("featured");

  const [savedIds, setSavedIds] = useState([]);
  const [joinChallenge, setJoinChallenge] = useState(null);

  const normalizedSearch = normalizeText(search);

  const filteredChallenges = useMemo(() => {
    let result = PREVIEW_CHALLENGES.filter((challenge) => {
      const searchText = normalizeText(
        [
          challenge.title,
          challenge.description,
          challenge.category,
        ].join(" ")
      );

      const matchesSearch =
        !normalizedSearch ||
        searchText.includes(normalizedSearch);

      const matchesCategory =
        category === "all" ||
        challenge.categoryId === category;

      const matchesDifficulty =
        difficulty === "all" ||
        challenge.difficulty === difficulty;

      const matchesDuration =
        duration === "all" ||
        challenge.durationDays === Number(duration);

      const matchesType =
        challengeType === "all" ||
        challenge.challengeType === challengeType;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesDifficulty &&
        matchesDuration &&
        matchesType
      );
    });

    if (sortBy === "shortest") {
      result = [...result].sort(
        (a, b) => a.durationDays - b.durationDays
      );
    }

    if (sortBy === "longest") {
      result = [...result].sort(
        (a, b) => b.durationDays - a.durationDays
      );
    }

    if (sortBy === "featured") {
      result = [...result].sort(
        (a, b) => Number(b.featured) - Number(a.featured)
      );
    }

    return result;
  }, [
    normalizedSearch,
    category,
    difficulty,
    duration,
    challengeType,
    sortBy,
  ]);

  const featuredChallenges = useMemo(
    () => PREVIEW_CHALLENGES.filter((item) => item.featured),
    []
  );

  const toggleSaved = (challengeId) => {
    setSavedIds((previous) =>
      previous.includes(challengeId)
        ? previous.filter((id) => id !== challengeId)
        : [...previous, challengeId]
    );
  };

  const openDetails = (challenge) => {
    const detailData = {
      id: challenge.id,
      title: challenge.title,
      description: challenge.description,
      category: challenge.category,
      category_icon: challenge.categoryIcon,
      difficulty_level: challenge.difficulty,
      visibility: "public",
      status: "open",
      duration_days: challenge.durationDays,
    };

    navigate(`/challenges/${challenge.id}`, {
      state: {
        challenge: detailData,
        from: "/challenges/explore",
      },
    });
  };

  const resetFilters = () => {
    setSearch("");
    setCategory("all");
    setDifficulty("all");
    setDuration("all");
    setChallengeType("all");
    setSortBy("featured");
  };

  return (
    <div
      dir="rtl"
      className="mx-auto w-full max-w-7xl space-y-6"
    >
      {/* Preview Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <span className="material-symbols-outlined text-xl text-amber-700">
          visibility
        </span>

        <div>
          <p className="text-xs font-bold text-amber-800">
            پیش‌نمایش رابط کاربری
          </p>

          <p className="mt-1 text-[11px] leading-6 text-amber-700">
            چالش‌های این صفحه داده نمونه هستند و اطلاعات واقعی کاربران یا
            آمار سامانه را نمایش نمی‌دهند. اتصال سرویس‌ها در مرحله بعد انجام می‌شود.
          </p>
        </div>
      </div>

      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-white p-5 shadow-sm sm:p-8">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-primary/5 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-secondary-container/40 blur-3xl" />

        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary-fixed px-3 py-1.5 text-[11px] font-semibold text-on-primary-fixed">
              <span className="material-symbols-outlined text-base">
                explore
              </span>

              کشف مسیرهای تازه رشد
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
              کاوش و کشف چالش‌های جدید
            </h1>

            <p className="text-sm leading-8 text-on-surface-variant">
              چالش متناسب با هدف خودت را پیدا کن و با ایجاد استمرار،
              قدم‌به‌قدم برای بهترشدن تلاش کن.
            </p>
          </div>

          <Link
            to="/challenges/create"
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-gradient-to-r from-primary to-primary-container px-5 py-3 text-sm font-bold text-white shadow-md transition hover:scale-[1.02] hover:shadow-lg active:scale-95 md:self-auto"
          >
            <span className="material-symbols-outlined text-xl">
              add_circle
            </span>

            ایجاد چالش جدید
          </Link>
        </div>

        {/* Metrics: intentionally unavailable before API */}
        <div className="relative z-10 mt-7 grid grid-cols-2 gap-3 rounded-xl bg-surface-container-low/70 p-4 sm:grid-cols-4 sm:gap-5">
          <PreviewMetric
            icon="groups"
            label="شرکت‌کنندگان فعال"
            color="green"
          />

          <PreviewMetric
            icon="military_tech"
            label="نشان‌های دریافت‌شده"
            color="purple"
          />

          <PreviewMetric
            icon="bolt"
            label="امتیاز XP توزیع‌شده"
            color="violet"
          />

          <PreviewMetric
            icon="local_fire_department"
            label="نرخ پایداری عادت‌ها"
            color="green"
          />
        </div>
      </section>

      {/* Featured Challenges */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-2xl text-secondary">
              stars
            </span>

            <h2 className="text-lg font-extrabold text-on-surface">
              چالش‌های منتخب
            </h2>
          </div>

          <span className="text-xs text-on-surface-variant">
            نمونه‌هایی برای نمایش طراحی کارت‌ها
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {featuredChallenges.map((challenge) => (
            <ChallengeCard
              key={`featured-${challenge.id}`}
              challenge={challenge}
              featured
              saved={savedIds.includes(challenge.id)}
              onToggleSave={toggleSaved}
              onViewDetails={openDetails}
              onJoin={setJoinChallenge}
            />
          ))}
        </div>
      </section>

      {/* Search and Filters */}
      <section className="space-y-5 rounded-2xl bg-white p-4 shadow-sm sm:p-6">
        {/* Search and Sort */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative min-w-0 flex-1">
            <span className="material-symbols-outlined pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xl text-on-surface-variant">
              search
            </span>

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="جستجوی نام چالش، مهارت یا دسته‌بندی..."
              aria-label="جستجوی چالش‌ها"
              className="w-full rounded-xl bg-surface-container-low py-3 pl-4 pr-11 text-sm text-on-surface outline-none transition placeholder:text-on-surface-variant focus:bg-surface-container focus:ring-2 focus:ring-primary/10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="shrink-0 text-xs font-semibold text-on-surface-variant">
              مرتب‌سازی:
            </span>

            <div className="flex flex-wrap rounded-xl bg-surface-container-low p-1">
              {SORT_OPTIONS.map((option) => {
                const active = sortBy === option.id;

                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setSortBy(option.id)}
                    aria-pressed={active}
                    className={`rounded-lg px-3 py-2 text-[11px] font-semibold transition ${
                      active
                        ? "bg-white text-primary shadow-sm"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Category Pills */}
        <div>
          <p className="mb-3 text-xs font-bold text-on-surface">
            دسته‌بندی چالش‌ها
          </p>

          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            {CATEGORIES.map((item) => {
              const active = category === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  aria-pressed={active}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                    active
                      ? "bg-primary text-white shadow-sm"
                      : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  }`}
                >
                  <span className="material-symbols-outlined text-base">
                    {item.icon}
                  </span>

                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Advanced Filters */}
        <div className="grid grid-cols-1 gap-3 border-t border-outline-variant/30 pt-4 lg:grid-cols-3">
          <FilterGroup
            label="سطح سختی:"
            value={difficulty}
            options={DIFFICULTIES}
            onChange={setDifficulty}
          />

          <FilterGroup
            label="مدت زمان:"
            value={duration}
            options={DURATIONS}
            onChange={setDuration}
          />

          <FilterGroup
            label="نوع چالش:"
            value={challengeType}
            options={CHALLENGE_TYPES}
            onChange={setChallengeType}
          />
        </div>

        {/* Active Filters and Reset */}
        {(search ||
          category !== "all" ||
          difficulty !== "all" ||
          duration !== "all" ||
          challengeType !== "all") && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant/30 pt-3">
            <p className="text-xs text-on-surface-variant">
              فیلترهای انتخاب‌شده روی کارت‌های نمونه اعمال شده‌اند.
            </p>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              <span className="material-symbols-outlined text-base">
                filter_alt_off
              </span>

              پاک‌کردن فیلترها
            </button>
          </div>
        )}
      </section>

      {/* Challenge List */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-extrabold text-on-surface">
              چالش‌های در حال ثبت‌نام
            </h2>

            <p className="mt-1 text-xs text-on-surface-variant">
              کارت‌های نمونه برای تکمیل رابط کاربری
            </p>
          </div>

          <span className="text-xs text-on-surface-variant">
            {formatNumber(filteredChallenges.length)} مورد در این پیش‌نمایش
          </span>
        </div>

        {filteredChallenges.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredChallenges.map((challenge) => (
              <ChallengeCard
                key={challenge.id}
                challenge={challenge}
                saved={savedIds.includes(challenge.id)}
                onToggleSave={toggleSaved}
                onViewDetails={openDetails}
                onJoin={setJoinChallenge}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-outline-variant bg-white px-5 py-12 text-center">
            <span className="material-symbols-outlined text-5xl text-outline-variant">
              search_off
            </span>

            <h3 className="mt-3 font-bold text-on-surface">
              چالشی با این مشخصات پیدا نشد
            </h3>

            <p className="mt-2 text-xs leading-6 text-on-surface-variant">
              عبارت جستجو یا فیلترهای انتخاب‌شده را تغییر بده.
            </p>

            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white transition hover:bg-primary-container"
            >
              پاک‌کردن فیلترها
            </button>
          </div>
        )}
      </section>

      {/* Create Challenge Callout */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-primary to-tertiary p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -bottom-16 -left-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

        <div className="relative z-10 flex flex-col items-center justify-between gap-5 text-center md:flex-row md:text-right">
          <div>
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold">
              پیشنهاد برای شروع
            </span>

            <h2 className="mt-3 text-lg font-extrabold sm:text-xl">
              چالش متناسب با هدفت پیدا نکردی؟
            </h2>

            <p className="mt-2 text-xs leading-7 text-white/80">
              می‌توانی طرح چالش خودت را بسازی و پس از تکمیل سرویس‌ها آن را منتشر کنی.
            </p>
          </div>

          <Link
            to="/challenges/create"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-xs font-bold text-primary transition hover:bg-primary-fixed"
          >
            <span className="material-symbols-outlined text-lg">
              add_circle
            </span>

            ایجاد چالش
          </Link>
        </div>
      </section>

      {/* More Challenges Placeholder */}
      <div className="flex flex-col items-center justify-between gap-3 rounded-xl bg-white px-4 py-4 shadow-sm sm:flex-row">
        <p className="text-xs text-on-surface-variant">
          بارگذاری فهرست کامل چالش‌ها پس از اتصال API فعال می‌شود.
        </p>

        <button
          type="button"
          disabled
          title="پس از اتصال API فعال می‌شود."
          className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-surface-container-low px-4 py-2.5 text-xs font-bold text-on-surface-variant opacity-60"
        >
          بارگذاری چالش‌های بیشتر

          <span className="material-symbols-outlined text-lg">
            expand_more
          </span>
        </button>
      </div>

      <JoinPreviewModal
        challenge={joinChallenge}
        onClose={() => setJoinChallenge(null)}
      />
    </div>
  );
}
