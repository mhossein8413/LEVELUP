
function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR").format(value ?? 0);
}

function getProgress(challenge) {
  const rawValue = challenge.progress_percent;

  if (
    rawValue === null ||
    rawValue === undefined ||
    rawValue === ""
  ) {
    return null;
  }

  const value = Number(rawValue);

  if (!Number.isFinite(value)) return null;

  return Math.min(100, Math.max(0, value));
}

function ChallengeMeta({ icon, children }) {
  if (children === null || children === undefined || children === "") {
    return null;
  }

  return (
    <span className="inline-flex items-center gap-1">
      <span className="material-symbols-outlined text-base text-primary">
        {icon}
      </span>
      {children}
    </span>
  );
}

function ChallengeCard({ challenge, onViewDetails }) {
  const progress = getProgress(challenge);

  const category =
    challenge.category?.name ||
    challenge.category_name ||
    challenge.category ||
    "بدون دسته‌بندی";

  const categoryIcon =
    challenge.category?.icon ||
    challenge.category_icon ||
    "flag";

  const remainingDays =
    challenge.remaining_days ??
    challenge.days_remaining;

  const participants =
    challenge.participants_count;

  const currentDay = challenge.current_day;
  const duration = challenge.duration_days;

  const hasDuration =
    currentDay != null && duration != null;

  const rank = challenge.rank;
  const rankXp = challenge.rank_xp;

  const todayStatus =
    challenge.today_status_label ||
    challenge.today_status;

  const rewardXp = challenge.reward_xp;

  const isCompleted = challenge.status === "completed";

  const imageUrl =
    challenge.cover_image_url ||
    challenge.image_url;

  return (
    <article className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-6">

      {/* Card content */}
      <div className="space-y-5">

        {/* Category and metadata */}
        <div className="flex flex-wrap items-center justify-between gap-3">

          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-fixed px-3 py-1 text-[11px] font-semibold text-primary">
            <span className="material-symbols-outlined text-[15px]">
              {categoryIcon}
            </span>

            {category}
          </span>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">

            {remainingDays != null && (
              <ChallengeMeta icon="schedule">
                {formatNumber(remainingDays)} روز باقی‌مانده
              </ChallengeMeta>
            )}

            <ChallengeMeta icon="group">
              {participants != null
                ? `${formatNumber(participants)} شرکت‌کننده`
                : null}
            </ChallengeMeta>

          </div>

        </div>


        {/* Title and description */}
        <div className="flex items-start gap-4">

          {imageUrl ? (
            <img
              src={imageUrl}
              alt=""
              loading="lazy"
              className="h-16 w-16 shrink-0 rounded-xl bg-slate-100 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-surface-container-low text-primary">
              <span className="material-symbols-outlined text-3xl">
                {categoryIcon}
              </span>
            </div>
          )}

          <div className="min-w-0 flex-1">

            <div className="flex flex-wrap items-center gap-2">

              <h3 className="text-base font-bold leading-7 text-slate-800">
                {challenge.title || challenge.name}
              </h3>

              {isCompleted && (
                <span className="rounded-full bg-secondary-container px-2 py-1 text-[10px] font-bold text-on-secondary-container">
                  تکمیل‌شده
                </span>
              )}

            </div>

            {challenge.description && (
              <p className="mt-1 text-xs leading-6 text-slate-500">
                {challenge.description}
              </p>
            )}

          </div>

        </div>


        {/* Progress */}
        <div className="space-y-2 rounded-xl bg-surface-container-low/70 p-3">

          <div className="flex items-center justify-between gap-2 text-xs">

            <span className="font-semibold text-slate-700">

              {hasDuration
                ? `پیشرفت چالش: ${formatNumber(currentDay)} از ${formatNumber(duration)} روز`
                : "پیشرفت چالش"}

            </span>

            <span className="font-extrabold text-primary">

              {progress !== null
                ? `${formatNumber(progress)}٪`
                : "—"}

            </span>

          </div>

          {progress !== null ? (
            <div
              className="h-2.5 overflow-hidden rounded-full bg-surface-container-high"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >

              <div
                className="h-full rounded-full bg-gradient-to-l from-primary to-primary-container transition-all duration-500"
                style={{
                  width: `${progress}%`,
                }}
              />

            </div>
          ) : (
            <div className="h-2.5 rounded-full bg-surface-container-high" />
          )}

        </div>


        {/* Rank and today's status */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">

          <div className="flex min-w-0 items-center gap-2 rounded-xl bg-surface-container-low/70 p-3">

            <span className="material-symbols-outlined shrink-0 text-xl text-primary">
              military_tech
            </span>

            <div className="min-w-0">

              <p className="text-[10px] text-slate-500">
                {challenge.rank_label || "رتبه در چالش"}
              </p>

              <p className="truncate text-xs font-bold text-slate-800">

                {rank != null
                  ? `رتبه ${formatNumber(rank)}`
                  : "هنوز تعیین نشده"}

                {rankXp != null &&
                  ` (${formatNumber(rankXp)} XP)`}

              </p>

            </div>

          </div>


          <div className="flex min-w-0 items-center gap-2 rounded-xl bg-secondary-container/25 p-3">

            <span className="material-symbols-outlined shrink-0 text-xl text-secondary">
              verified
            </span>

            <div className="min-w-0">

              <p className="text-[10px] font-semibold text-secondary">
                وضعیت امروز
              </p>

              <p className="truncate text-xs font-bold text-slate-800">
                {todayStatus || "اطلاعاتی ثبت نشده"}
              </p>

            </div>

          </div>

        </div>


        {/* Reward */}
        {rewardXp != null && (
          <div className="flex items-center gap-2 text-xs font-semibold text-primary">
            <span className="material-symbols-outlined text-lg">
              bolt
            </span>

            پاداش تکمیل چالش: {formatNumber(rewardXp)} XP
          </div>
        )}

      </div>


      {/* Footer */}
      <div className="mt-5 border-t border-slate-100 pt-4">

        <button
          type="button"
          disabled={!onViewDetails}
          onClick={() => onViewDetails?.(challenge)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-surface-container-low px-4 py-3 text-xs font-bold text-primary transition-colors hover:bg-primary-fixed disabled:cursor-not-allowed disabled:opacity-70"
        >

          مشاهده جزئیات و رتبه‌بندی چالش

          <span className="material-symbols-outlined text-base">
            arrow_back
          </span>

        </button>

      </div>

    </article>
  );
}

export default ChallengeCard;
