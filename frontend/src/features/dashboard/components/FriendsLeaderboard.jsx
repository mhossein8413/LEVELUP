import { getMediaUrl } from "../../../utils/media";


function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR").format(value);
}

function getInitials(name) {
  if (!name) return "؟";

  return name.trim().charAt(0);
}

function FriendsLeaderboard({ friends, currentUserId }) {
  const hasData = Array.isArray(friends);
  const visibleFriends = hasData ? friends.slice(0, 5) : [];

  return (
    <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-2xl text-indigo-600">
            groups
          </span>

          <h2 className="font-bold text-slate-800">
            جدول کوتاه دوستان
          </h2>
        </div>

        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          لیگ دوستان
        </span>
      </div>

      {!hasData ? (
        <div className="rounded-xl bg-slate-50 px-4 py-5 text-center">
          <span className="material-symbols-outlined text-3xl text-slate-300">
            group
          </span>

          <p className="mt-2 text-sm font-medium text-slate-600">
            اطلاعات رتبه‌بندی دوستان هنوز دریافت نمی‌شود.
          </p>

          <p className="mt-1 text-xs leading-6 text-slate-400">
            پس از آماده‌شدن سرویس دوستان و رتبه‌بندی، جایگاه اعضا اینجا نمایش داده می‌شود.
          </p>
        </div>
      ) : visibleFriends.length === 0 ? (
        <div className="rounded-xl bg-slate-50 px-4 py-5 text-center">
          <span className="material-symbols-outlined text-3xl text-slate-300">
            person_add
          </span>

          <p className="mt-2 text-sm font-medium text-slate-600">
            هنوز اطلاعاتی برای جدول دوستان وجود ندارد.
          </p>

          <p className="mt-1 text-xs text-slate-400">
            با اضافه‌شدن دوستان، رتبه‌بندی اینجا نمایش داده می‌شود.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visibleFriends.map((friend, index) => {
            const name =
              friend.name || friend.full_name || friend.username || "کاربر";

            const friendId = friend.user_id ?? friend.id;

            const isCurrentUser =
              Boolean(friend.is_current_user) ||
              (
                currentUserId != null &&
                friendId != null &&
                String(friendId) === String(currentUserId)
              );

            const xpValue = friend.total_xp ?? friend.xp;

            const hasXp =
              xpValue !== null &&
              xpValue !== undefined &&
              Number.isFinite(Number(xpValue));

            const rank = Number.isFinite(Number(friend.rank))
              ? Number(friend.rank)
              : index + 1;

            const rankClass =
              rank === 1
                ? "text-amber-600"
                : rank === 2
                  ? "text-indigo-600"
                  : "text-slate-500";

            return (
              <div
                key={friendId ?? `${name}-${index}`}
                className={`flex items-center justify-between gap-2 rounded-xl p-2 transition-colors ${
                  isCurrentUser
                    ? "border border-indigo-100 bg-indigo-50/70"
                    : "hover:bg-slate-50"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`w-5 shrink-0 text-center text-sm font-extrabold ${rankClass}`}>
                    {formatNumber(rank)}
                  </span>

                  {friend.avatar_url ? (
                    <img
                      src={getMediaUrl(friend.avatar_url)}
                      alt={name}
                      className="h-9 w-9 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-600">
                      {getInitials(name)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className={`truncate text-sm font-bold ${
                      isCurrentUser ? "text-indigo-700" : "text-slate-700"
                    }`}>
                      {name}
                    </p>

                    <p className="mt-0.5 text-xs text-slate-500">
                      {hasXp
                        ? `${formatNumber(Number(xpValue))} XP`
                        : "امتیاز ثبت نشده"}
                    </p>
                  </div>
                </div>

                {isCurrentUser && (
                  <span className="shrink-0 rounded-md bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white">
                    جایگاه شما
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

    </section>
  );
}

export default FriendsLeaderboard;
