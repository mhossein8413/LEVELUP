import {
  useCallback,
  useEffect,
  useState,
} from "react";

import { getMediaUrl } from "../../utils/media";

/* =========================================
   Constants
========================================= */

const TIME_FILTERS = [
  { id: "week", label: "این هفته" },
  { id: "month", label: "این ماه" },
  { id: "all", label: "کل زمان‌ها" },
];

const CATEGORIES = [
  {
    id: "all",
    label: "همه موضوعات",
    icon: "auto_awesome",
  },
  {
    id: "study",
    label: "درس و مطالعه",
    icon: "menu_book",
  },
  {
    id: "fitness",
    label: "ورزش و تندرستی",
    icon: "fitness_center",
  },
  {
    id: "time",
    label: "مدیریت زمان",
    icon: "schedule",
  },
  {
    id: "growth",
    label: "رشد فردی",
    icon: "psychology",
  },
  {
    id: "habits",
    label: "عادت‌های روزانه",
    icon: "task_alt",
  },
];

const PODIUM_SLOTS = [
  {
    rank: 2,
    label: "رتبه دوم",
    medal: "🥈",
    color: "border-slate-200",
    background: "bg-slate-50",
  },
  {
    rank: 1,
    label: "رتبه اول",
    medal: "🥇",
    color: "border-amber-200",
    background: "bg-amber-50/60",
  },
  {
    rank: 3,
    label: "رتبه سوم",
    medal: "🥉",
    color: "border-orange-200",
    background: "bg-orange-50/50",
  },
];


/* =========================================
   Helpers
========================================= */

function formatNumber(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "—";
  }

  return new Intl.NumberFormat("fa-IR").format(value);
}

function getDisplayName(user) {
  return (
    user.profile?.display_name ||
    user.display_name ||
    user.full_name ||
    user.username ||
    "کاربر"
  );
}

function isPublicProfile(user) {
  const profile = user.profile || {};

  const visibility =
    user.profile_visibility ||
    profile.visibility ||
    user.preferences?.visibility;

  return (
    user.is_profile_public === true ||
    String(visibility).toLowerCase() === "public"
  );
}


/* =========================================
   Reusable Components
========================================= */

function PreviewNotice() {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
      <span className="material-symbols-outlined text-xl text-amber-700">
        info
      </span>

      <div>
        <p className="text-xs font-bold text-amber-800">
          سرویس رتبه‌بندی متصل نیست
        </p>

        <p className="mt-1 text-[11px] leading-6 text-amber-700">
          اطلاعات رتبه‌ها، امتیازها و کاربران پس از اتصال API
          از سرور دریافت خواهد شد. مقادیر این صفحه فعلاً
          به‌صورت جایگاه‌های خالی نمایش داده می‌شوند.
        </p>
      </div>
    </div>
  );
}


function MetricCard({
  icon,
  label,
  description,
}) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-primary">
          <span className="material-symbols-outlined text-xl">
            {icon}
          </span>
        </div>

        <div className="min-w-0">
          <p className="text-[11px] text-on-surface-variant">
            {label}
          </p>

          <p className="mt-1 text-xl font-extrabold text-on-surface">
            —
          </p>

          <p className="mt-1 text-[10px] text-on-surface-variant">
            {description}
          </p>
        </div>
      </div>
    </div>
  );
}


function PodiumCard({ slot }) {
  const isFirst = slot.rank === 1;

  return (
    <div
      className={`relative flex min-h-[230px] flex-col items-center justify-center rounded-2xl border p-5 text-center shadow-sm transition-transform hover:-translate-y-1 ${
        slot.color
      } ${slot.background} ${
        isFirst ? "md:min-h-[260px]" : ""
      }`}
    >
      <div
        className={`flex items-center justify-center rounded-full bg-white shadow-sm ${
          isFirst ? "h-20 w-20" : "h-16 w-16"
        }`}
      >
        <span className={isFirst ? "text-4xl" : "text-3xl"}>
          {slot.medal}
        </span>
      </div>

      <h3 className="mt-4 text-sm font-extrabold text-on-surface">
        {slot.label}
      </h3>

      <p className="mt-2 text-xs text-on-surface-variant">
        اطلاعات کاربر نمایش داده می‌شود
      </p>

      <div className="mt-4 w-full rounded-xl bg-white/80 px-4 py-3">
        <p className="text-[10px] text-on-surface-variant">
          امتیاز
        </p>

        <p className="mt-1 text-lg font-extrabold text-primary">
          —
        </p>
      </div>
    </div>
  );
}


function EmptyLeaderboard() {
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center px-5 py-10 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-primary-fixed text-primary">
        <span className="material-symbols-outlined text-4xl">
          leaderboard
        </span>
      </div>

      <h3 className="mt-5 text-base font-extrabold text-on-surface">
        هنوز اطلاعاتی برای رتبه‌بندی وجود ندارد
      </h3>

      <p className="mt-2 max-w-lg text-xs leading-7 text-on-surface-variant">
        بعد از اتصال سرویس رتبه‌بندی، فهرست کاربران،
        امتیاز XP، میزان استمرار و روند تغییر رتبه در این قسمت
        نمایش داده خواهد شد.
      </p>
    </div>
  );
}


function SectionTitle({
  icon,
  children,
  description,
}) {
  return (
    <div className="mb-5">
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


/* =========================================
   Public Profile Items
========================================= */

function PublicItemsSection({
  title,
  icon,
  items,
  emptyMessage,
}) {
  return (
    <section className="rounded-2xl bg-surface-container-low/60 p-4">
      <div className="mb-4 flex items-center gap-2">
        <span className="material-symbols-outlined text-xl text-primary">
          {icon}
        </span>

        <h3 className="text-sm font-extrabold text-on-surface">
          {title}
        </h3>
      </div>

      {items.length > 0 ? (
        <div className="space-y-3">
          {items.map((item, index) => (
            <article
              key={item.id ?? item.title ?? item.name ?? index}
              className="rounded-xl bg-white p-4"
            >
              <h4 className="text-sm font-bold text-on-surface">
                {item.title || item.name || "بدون عنوان"}
              </h4>

              {item.description && (
                <p className="mt-2 text-xs leading-6 text-on-surface-variant">
                  {item.description}
                </p>
              )}

              {(item.status_label || item.frequency_label) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.status_label && (
                    <span className="rounded-full bg-primary-fixed px-3 py-1 text-[10px] font-semibold text-primary">
                      {item.status_label}
                    </span>
                  )}

                  {item.frequency_label && (
                    <span className="rounded-full bg-secondary-container/40 px-3 py-1 text-[10px] font-semibold text-secondary">
                      {item.frequency_label}
                    </span>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-xl bg-white p-4 text-xs leading-6 text-on-surface-variant">
          {emptyMessage}
        </p>
      )}
    </section>
  );
}


/* =========================================
   User Profile Modal
========================================= */

function LeaderboardUserModal({
  user,
  onClose,
}) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;

      window.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [onClose]);

  const profile = user.profile || {};

  const publicProfile = isPublicProfile(user);

  const displayName = getDisplayName(user);

  /*
   * فقط اطلاعاتی که به‌طور مشخص به‌عنوان عمومی
   * از API دریافت شده‌اند در این قسمت نمایش داده می‌شوند.
   */
  const publicGoals = Array.isArray(user.public_goals)
    ? user.public_goals
    : [];

  const publicHabits = Array.isArray(user.public_habits)
    ? user.public_habits
    : [];

  const avatarUrl = getMediaUrl(
    profile.avatar_url ||
    user.avatar_url
  );

  const bio =
    profile.bio ||
    user.bio;

  const levelLabel =
    profile.level_label ||
    user.level_label;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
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
        aria-labelledby="leaderboard-user-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
      >
        {/* Modal Header */}

        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2
              id="leaderboard-user-title"
              className="text-lg font-extrabold text-on-surface"
            >
              پروفایل کاربر
            </h2>

            <p className="mt-1 text-xs text-on-surface-variant">
              اطلاعات و فعالیت‌های قابل مشاهده کاربر
            </p>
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

        {/* Private Profile */}

        {!publicProfile ? (
          <div className="flex flex-col items-center rounded-2xl bg-surface-container-low px-5 py-10 text-center">
            <span className="material-symbols-outlined text-5xl text-outline">
              lock
            </span>

            <h3 className="mt-4 text-base font-bold text-on-surface">
              این پروفایل خصوصی است
            </h3>

            <p className="mt-2 max-w-sm text-xs leading-7 text-on-surface-variant">
              این کاربر اطلاعات پروفایل، اهداف و عادت‌های خود را
              برای عموم قابل مشاهده نکرده است.
            </p>
          </div>
        ) : (
          <div className="space-y-5">

            {/* Public User Information */}

            <section className="rounded-2xl bg-primary-fixed/30 p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">

                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="h-20 w-20 rounded-2xl bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary-fixed text-primary">
                    <span className="material-symbols-outlined text-4xl">
                      person
                    </span>
                  </div>
                )}

                <div className="min-w-0">
                  <h3 className="text-lg font-extrabold text-on-surface">
                    {displayName}
                  </h3>

                  {user.username && (
                    <p className="mt-1 text-xs text-on-surface-variant">
                      @{user.username}
                    </p>
                  )}

                  {levelLabel && (
                    <span className="mt-3 inline-flex rounded-full bg-white px-3 py-1 text-xs font-bold text-primary">
                      {levelLabel}
                    </span>
                  )}
                </div>
              </div>

              {bio && (
                <p className="mt-4 border-t border-primary/10 pt-4 text-xs leading-7 text-on-surface-variant">
                  {bio}
                </p>
              )}
            </section>

            {/* Public Goals */}

            <PublicItemsSection
              title="اهداف عمومی"
              icon="track_changes"
              items={publicGoals}
              emptyMessage="این کاربر هنوز هدف عمومی برای نمایش ندارد."
            />

            {/* Public Habits */}

            <PublicItemsSection
              title="عادت‌های عمومی"
              icon="event_repeat"
              items={publicHabits}
              emptyMessage="این کاربر هنوز عادت عمومی برای نمایش ندارد."
            />

          </div>
        )}

        {/* Modal Footer */}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition hover:bg-primary-container"
        >
          بستن
        </button>
      </section>
    </div>
  );
}


/* =========================================
   Main Page
========================================= */

export default function LeaderboardPage() {
  const [activePeriod, setActivePeriod] = useState("week");

  const [activeCategory, setActiveCategory] = useState("all");

  const [selectedUser, setSelectedUser] = useState(null);

  /*
   * فعلاً API رتبه‌بندی متصل نشده است.
   * پس از اتصال سرویس، کاربران واقعی در این آرایه قرار می‌گیرند.
   */
  const leaderboardUsers = [];

  /*
   * با useCallback از ساخته‌شدن مکرر تابع بستن Modal
   * و اجرای غیرضروری effect جلوگیری می‌کنیم.
   */
  const closeUserModal = useCallback(() => {
    setSelectedUser(null);
  }, []);


  return (
    <div
      dir="rtl"
      className="mx-auto w-full max-w-7xl space-y-6"
    >

      {/* =================================
          Preview Notice
      ================================= */}

      <PreviewNotice />


      {/* =================================
          Hero and Filters
      ================================= */}

      <section className="relative overflow-hidden rounded-2xl bg-white p-5 shadow-sm sm:p-7">
        <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-primary-fixed/50 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-64 w-64 rounded-full bg-secondary-container/30 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-6">

          {/* Header */}

          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-secondary-container px-3 py-1 text-[11px] font-bold text-on-secondary-container">
                <span className="material-symbols-outlined text-base">
                  celebration
                </span>

                رقابت دوستانه
              </span>

              <h1 className="text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl">
                جدول رتبه‌بندی و پیشرفت دوستانه
              </h1>

              <p className="flex items-center gap-1.5 text-xs leading-7 text-on-surface-variant sm:text-sm">
                <span className="material-symbols-outlined text-lg text-tertiary">
                  spa
                </span>

                رقابت با خود، انگیزه از دیگران؛ رشد جمعی پایدار
              </p>
            </div>

            {/* Time Filters */}

            <div className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-surface-container p-1">
              {TIME_FILTERS.map((filter) => {
                const isActive =
                  activePeriod === filter.id;

                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setActivePeriod(filter.id)}
                    aria-pressed={isActive}
                    className={`shrink-0 rounded-lg px-4 py-2.5 text-[11px] font-semibold transition ${
                      isActive
                        ? "bg-white text-primary shadow-sm"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </div>


          {/* Category Filters */}

          <div className="border-t border-outline-variant/30 pt-5">
            <p className="mb-3 text-xs font-bold text-on-surface">
              دسته‌بندی موضوعی
            </p>

            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {CATEGORIES.map((category) => {
                const isActive =
                  activeCategory === category.id;

                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setActiveCategory(category.id)}
                    aria-pressed={isActive}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[11px] font-semibold transition ${
                      isActive
                        ? "bg-primary text-white shadow-sm"
                        : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    }`}
                  >
                    <span className="material-symbols-outlined text-base">
                      {category.icon}
                    </span>

                    {category.label}
                  </button>
                );
              })}
            </div>

            <p className="mt-2 text-[10px] leading-5 text-on-surface-variant">
              فیلترهای انتخابی پس از اتصال اطلاعات رتبه‌بندی
              روی نتایج واقعی اعمال خواهند شد.
            </p>
          </div>
        </div>
      </section>


      {/* =================================
          Summary
      ================================= */}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          icon="military_tech"
          label="جایگاه من"
          description="رتبه فعلی در این بازه"
        />

        <MetricCard
          icon="bolt"
          label="امتیاز من"
          description="مجموع XP در این بازه"
        />

        <MetricCard
          icon="groups"
          label="اعضای فعال"
          description="تعداد کاربران حاضر در رتبه‌بندی"
        />
      </section>


      {/* =================================
          Top 3
      ================================= */}

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-extrabold text-on-surface">
            برترین‌های این بازه
          </h2>

          <p className="mt-1 text-xs text-on-surface-variant">
            سه جایگاه نخست جدول رتبه‌بندی
          </p>
        </div>

        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
          {PODIUM_SLOTS.map((slot) => (
            <PodiumCard
              key={slot.rank}
              slot={slot}
            />
          ))}
        </div>
      </section>


      {/* =================================
          Ranking Table
      ================================= */}

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <div className="p-5 sm:p-6">

          <SectionTitle
            icon="leaderboard"
            description="رتبه، استمرار فعالیت، امتیاز و روند پیشرفت اعضا"
          >
            فهرست رتبه‌بندی
          </SectionTitle>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] border-separate border-spacing-y-2 text-right">

              <thead>
                <tr className="text-[11px] text-on-surface-variant">

                  <th className="px-3 py-3 font-semibold">
                    رتبه
                  </th>

                  <th className="px-3 py-3 font-semibold">
                    کاربر
                  </th>

                  <th className="px-3 py-3 text-center font-semibold">
                    استمرار
                  </th>

                  <th className="px-3 py-3 text-center font-semibold">
                    امتیاز XP
                  </th>

                  <th className="px-3 py-3 text-center font-semibold">
                    روند رتبه
                  </th>

                </tr>
              </thead>


              <tbody>
                {leaderboardUsers.length > 0 ? (
                  leaderboardUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="bg-surface transition hover:bg-primary-fixed/20"
                    >

                      {/* Rank */}

                      <td className="rounded-r-xl px-3 py-4 text-sm font-extrabold text-primary">
                        {user.rank != null
                          ? formatNumber(user.rank)
                          : "—"}
                      </td>


                      {/* User */}

                      <td className="px-3 py-4">
                        <button
                          type="button"
                          onClick={() => setSelectedUser(user)}
                          className="flex items-center gap-3 text-right transition hover:text-primary"
                          aria-label={`مشاهده پروفایل ${getDisplayName(user)}`}
                        >
                          {user.avatar_url ? (
                            <img
                              src={getMediaUrl(user.avatar_url)}
                              alt=""
                              className="h-10 w-10 rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-fixed text-primary">
                              <span className="material-symbols-outlined">
                                person
                              </span>
                            </span>
                          )}

                          <span>
                            <span className="block text-xs font-bold">
                              {getDisplayName(user)}
                            </span>

                            <span className="mt-1 block text-[10px] text-on-surface-variant">
                              مشاهده پروفایل
                            </span>
                          </span>
                        </button>
                      </td>


                      {/* Streak */}

                      <td className="px-3 py-4 text-center text-xs">
                        {user.streak_days != null
                          ? `${formatNumber(user.streak_days)} روز`
                          : "—"}
                      </td>


                      {/* XP */}

                      <td className="px-3 py-4 text-center text-sm font-bold text-primary">
                        {user.xp != null
                          ? formatNumber(user.xp)
                          : "—"}
                      </td>


                      {/* Rank Change */}

                      <td className="rounded-l-xl px-3 py-4 text-center text-xs">
                        {user.rank_change_label || "—"}
                      </td>

                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="rounded-xl border border-dashed border-outline-variant bg-surface-container-low/50"
                    >
                      <EmptyLeaderboard />
                    </td>
                  </tr>
                )}
              </tbody>

            </table>
          </div>


          {/* Pagination */}

          <div className="mt-5 flex flex-col items-center justify-between gap-3 border-t border-outline-variant/30 pt-5 sm:flex-row">

            <p className="text-xs text-on-surface-variant">
              تعداد اعضا و صفحه‌بندی پس از دریافت اطلاعات مشخص می‌شود.
            </p>

            <button
              type="button"
              disabled
              title="پس از اتصال API فعال می‌شود."
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-surface-container-low px-4 py-2.5 text-xs font-bold text-on-surface-variant opacity-60"
            >
              مشاهده رتبه‌های بعدی

              <span className="material-symbols-outlined text-base">
                expand_more
              </span>
            </button>

          </div>
        </div>
      </section>


      {/* =================================
          My Ranking
      ================================= */}

      <section className="rounded-2xl border border-primary/10 bg-primary-fixed/30 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
              <span className="material-symbols-outlined text-2xl">
                person
              </span>
            </div>

            <div>
              <h2 className="text-sm font-extrabold text-on-surface">
                جایگاه من در جدول
              </h2>

              <p className="mt-1 text-xs leading-6 text-on-surface-variant">
                رتبه و امتیاز حساب کاربری پس از اتصال سرویس نمایش داده می‌شود.
              </p>
            </div>
          </div>


          <div className="flex items-center gap-5 rounded-xl bg-white px-5 py-3">

            <div className="text-center">
              <p className="text-[10px] text-on-surface-variant">
                رتبه
              </p>

              <p className="mt-1 text-lg font-extrabold text-primary">
                —
              </p>
            </div>

            <div className="h-8 w-px bg-outline-variant/50" />

            <div className="text-center">
              <p className="text-[10px] text-on-surface-variant">
                XP
              </p>

              <p className="mt-1 text-lg font-extrabold text-primary">
                —
              </p>
            </div>

          </div>
        </div>
      </section>


      {/* =================================
          Community Message
      ================================= */}

      <section className="flex flex-col items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm sm:flex-row sm:p-6">

        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container">
            <span className="material-symbols-outlined text-2xl">
              favorite
            </span>
          </div>

          <div>
            <h2 className="text-sm font-extrabold text-on-surface">
              اصل رفاقت در کنار رقابت سالم
            </h2>

            <p className="mt-1 max-w-2xl text-xs leading-7 text-on-surface-variant">
              هدف جدول رتبه‌بندی مقایسه مخرب نیست؛ دیدن تلاش
              همگانی و گرفتن انگیزه برای پیشرفت خودمان است.
            </p>
          </div>
        </div>

      </section>


      {/* =================================
          User Profile Modal
      ================================= */}

      {selectedUser && (
        <LeaderboardUserModal
          user={selectedUser}
          onClose={closeUserModal}
        />
      )}

    </div>
  );
}