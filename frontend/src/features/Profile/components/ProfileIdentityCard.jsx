import { useState } from "react";
import EditProfileModal from "./EditProfileModal";
import { getMediaUrl } from "../../../utils/media";

function ProfileIdentityCard({ user, profile }) {
  const [isEditOpen, setIsEditOpen] = useState(false);

  const fullName = [user?.first_name, user?.last_name]
    .filter(Boolean)
    .join(" ");

  const displayName =
    profile?.display_name ||
    fullName ||
    user?.username ||
    "کاربر LevelUp";

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");

  return (
    <>
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-6 shadow-xl sm:p-8">
        {/* Decorative background */}
        <div className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-64 w-64 rounded-full bg-purple-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
          {/* Avatar */}
          <div className="flex shrink-0 justify-center sm:justify-start">
            <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-white/10 bg-gradient-to-br from-indigo-500 to-purple-600 text-3xl font-bold text-white shadow-lg">
              <span>{initials || "U"}</span>
              {profile?.avatar_url && (
                <img
                  src={getMediaUrl(profile.avatar_url)}
                  alt={displayName}
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              )}
            </div>
          </div>

          {/* User information */}
          <div className="min-w-0 flex-1 text-center sm:text-right">
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              {displayName}
            </h1>

            {user?.username && (
              <p className="mt-2 text-sm text-indigo-300" dir="ltr">
                @{user.username}
              </p>
            )}

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:mx-0">
              {profile?.bio || "هنوز توضیحی برای پروفایل خود ثبت نکرده‌اید."}
            </p>
          </div>

          {/* Edit button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="w-full rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-5 py-3 text-sm font-semibold text-indigo-200 transition hover:border-indigo-400/60 hover:bg-indigo-500/25 sm:w-auto"
            >
              <span className="flex items-center justify-center gap-2">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m16.862 4.487 2.651 2.651M8 16l8.862-8.862a1.875 1.875 0 0 1 2.652 2.652L10.65 18.65 6 20l1.35-4.65Z"
                  />
                </svg>
                ویرایش مشخصات
              </span>
            </button>
          </div>
        </div>
      </section>

      <EditProfileModal
        open={isEditOpen}
        profile={profile}
        onClose={() => setIsEditOpen(false)}
      />
    </>
  );
}

export default ProfileIdentityCard;