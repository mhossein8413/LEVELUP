
function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits: 1,
  }).format(value ?? 0);
}

function getChallengeProgress(challenge) {
  const value = Number(challenge.progress_percent);

  if (!Number.isFinite(value)) return null;

  return Math.min(100, Math.max(0, value));
}

function getChallengeStatus(status) {
  const statuses = {
    active: {
      label: "در حال انجام",
      className: "bg-secondary-container text-on-secondary-container",
    },
    open: {
      label: "در انتظار شروع",
      className: "bg-surface-container text-on-surface-variant",
    },
    completed: {
      label: "تکمیل‌شده",
      className: "bg-primary-fixed text-on-primary-fixed",
    },
    pending: {
      label: "در انتظار",
      className: "bg-surface-container text-on-surface-variant",
    },
  };

  return statuses[status] || null;
}

function ChallengeCard({ challenge }) {
  const progress = getChallengeProgress(challenge);

  const status = getChallengeStatus(challenge.status);

  const currentDay = challenge.current_day;
  const totalDays = challenge.duration_days;

  const hasDayProgress =
    currentDay != null && totalDays != null;

  const rank = challenge.rank;
  const participantsCount = challenge.participants_count;

  const rewardXp = challenge.reward_xp;

  const imageUrl =
    challenge.image_url ||
    challenge.cover_image_url;

  return (
    <article className="flex flex-col justify-between gap-4 rounded-2xl bg-surface-container-lowest p-4 shadow-sm transition-all hover:shadow-md md:flex-row md:items-center">

      {/* Challenge information */}
      <div className="flex min-w-0 items-start gap-3">

        {imageUrl ? (
          <img
            src={imageUrl}
            alt=""
            loading="lazy"
            className="h-14 w-14 shrink-0 rounded-xl object-cover"
          />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-tertiary-fixed text-on-tertiary-fixed">

            <span className="material-symbols-outlined text-3xl">
              flag
            </span>

          </div>
        )}

        <div className="min-w-0 flex-1 space-y-2">

          <div className="flex flex-wrap items-center gap-2">

            <h3 className="break-words font-bold text-on-surface">
              {challenge.title || challenge.name || "چالش"}
            </h3>

            {hasDayProgress && (
              <span className="rounded-md bg-secondary-container px-2 py-1 text-[10px] font-bold text-on-secondary-container">
                روز {formatNumber(currentDay)} از {formatNumber(totalDays)}
              </span>
            )}

            {status && (
              <span className={`rounded-md px-2 py-1 text-[10px] font-bold ${status.className}`}>
                {status.label}
              </span>
            )}

            {rewardXp != null && (
              <span className="rounded-md bg-primary-fixed px-2 py-1 text-[10px] font-bold text-on-primary-fixed">
                پاداش {formatNumber(rewardXp)} XP
              </span>
            )}

          </div>

          {challenge.description && (
            <p className="text-xs leading-6 text-on-surface-variant">
              {challenge.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-on-surface-variant">

            {rank != null && (
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-sm">
                  leaderboard
                </span>
                رتبه {formatNumber(rank)}

                {participantsCount != null && (
                  <> از {formatNumber(participantsCount)} نفر </>
                )}
              </span>
            )}

            {challenge.remaining_time_label && (
              <span className="flex items-center gap-1 text-error">
                <span className="material-symbols-outlined text-sm">
                  alarm
                </span>
                {challenge.remaining_time_label}
              </span>
            )}

            {challenge.deadline_label && (
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-sm">
                  calendar_clock
                </span>
                {challenge.deadline_label}
              </span>
            )}

          </div>

        </div>

      </div>

      {/* Progress */}
      <div className="flex w-full shrink-0 flex-col gap-2 md:w-44">

        <div className="flex items-center justify-between gap-2 text-xs">

          <span className="text-on-surface-variant">
            پیشرفت چالش
          </span>

          <span className="font-bold text-primary">
            {progress !== null
              ? `${formatNumber(progress)}٪`
              : "—"}
          </span>

        </div>

        {progress !== null ? (
          <div
            className="h-2 overflow-hidden rounded-full bg-surface-container-highest"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="پیشرفت چالش"
          >

            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${progress}%` }}
            />

          </div>
        ) : (
          <div className="h-2 rounded-full bg-surface-container-highest" />
        )}

      </div>

    </article>
  );
}

export default function ActiveChallenges({
  challenges,
  onOpenChallenge,
}) {
  const hasChallengeData = Array.isArray(challenges);

  const challengeList = hasChallengeData
    ? challenges.filter(
        (challenge) =>
          challenge.status !== "completed" &&
          challenge.status !== "cancelled"
      )
    : [];

  return (
    <section className="space-y-4">

      {/* Section Header */}
      <div className="flex items-center justify-between gap-3">

        <div className="flex min-w-0 items-center gap-2">

          <span className="material-symbols-outlined text-2xl text-primary">
            flag
          </span>

          <h2 className="text-lg font-bold text-on-surface">
            چالش‌های فعال شما
          </h2>

          <span className="shrink-0 rounded-full bg-surface-container px-2.5 py-1 text-xs font-bold text-on-surface-variant">
            {hasChallengeData
              ? formatNumber(challengeList.length)
              : "—"}
          </span>

        </div>

      </div>

      {/* Challenge List */}
      {!hasChallengeData ? (

        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest px-5 py-9 text-center">

          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary-fixed text-primary">

            <span className="material-symbols-outlined text-2xl">
              flag
            </span>

          </div>

          <h3 className="mt-3 font-bold text-on-surface">
            چالش‌های فعال
          </h3>

          <p className="mx-auto mt-2 max-w-sm text-xs leading-6 text-on-surface-variant">
            در حال دریافت اطلاعات چالش‌ها هستیم.
          </p>

        </div>

      ) : challengeList.length > 0 ? (

        <div className="space-y-3">

          {challengeList.map((challenge) => (

            <div key={challenge.id}>

              <ChallengeCard challenge={challenge} />

              {onOpenChallenge && (
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onOpenChallenge(challenge)}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary-fixed px-3 py-2 text-xs font-bold text-on-primary-fixed transition hover:bg-primary hover:text-white"
                  >
                    مشاهده جزئیات چالش
                    <span className="material-symbols-outlined text-sm">arrow_back</span>
                  </button>
                </div>
              )}

            </div>

          ))}

        </div>

      ) : (

        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest px-5 py-9 text-center">

          <span className="material-symbols-outlined text-4xl text-outline-variant">
            emoji_events
          </span>

          <h3 className="mt-3 font-bold text-on-surface">
            در حال حاضر چالش فعالی نداری
          </h3>

          <p className="mt-2 text-xs text-on-surface-variant">
            با شرکت در چالش‌ها می‌توانی مسیر پیشرفتت را جذاب‌تر کنی.
          </p>

        </div>

      )}

    </section>
  );
}
