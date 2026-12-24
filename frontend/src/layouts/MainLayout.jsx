
import { useState } from "react";

import {
  Link,
  NavLink,
  Outlet,
  useNavigate,
} from "react-router-dom";

import { useQueryClient } from "@tanstack/react-query";

import { useAuthStore } from "../stores/authStore";
import { useProfile } from "../features/Profile/hooks/useProfile";
import { getMediaUrl } from "../utils/media";


const navigationItems = [
  {
    label: "داشبورد",
    icon: "grid_view",
    to: "/dashboard",
  },
  {
    label: "چالش‌های من",
    icon: "flag",
    to: "/challenges",
  },
  {
  label: "جدول رتبه‌بندی",
  icon: "leaderboard",
  to: "/leaderboard",
  },
  
  {
    label: "کاوش چالش‌ها",
    icon: "explore",
    to: "/challenges/explore",
  },

  {
    label: "ایجاد چالش",
    icon: "add_circle",
    to: "/challenges/create",
  },
  {
  label: "تایمر تمرکز",
  icon: "timer",
  to: "/focus-timer",
},
  {
    label: "اهداف و عادت‌ها",
    icon: "track_changes",
    to: "/goals",
  },
  {
  label: "آمار و پیشرفت",
  icon: "insights",
  to: "/analytics",
  },
  {
  label: "دوستان و گروه‌ها",
  icon: "group",
  to: "/friends-and-groups",
  },
  {
  label: "دستاوردها و نشان‌ها",
  icon: "military_tech",
  to: "/achievements",
  },
  {
  label: "جریان اجتماعی",
  icon: "forum",
  to: "/social-feed",
  },
];


function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const authUser = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);

  const { data: profileData } = useProfile();

  const profileUser = profileData?.user;
  const profile = profileData?.profile;

  const fullName = [
    profileUser?.first_name,
    profileUser?.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  const displayName =
    profile?.display_name ||
    fullName ||
    authUser?.username ||
    "کاربر LevelUp";

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");

  const avatarUrl = getMediaUrl(profile?.avatar_url);

  const secondaryText =
    authUser?.email ||
    (authUser?.username
      ? `@${authUser.username}`
      : "عضو LEVEL UP");

  const closeSidebar = () => {
    setSidebarOpen(false);
  };


  // Logout
  const handleLogout = () => {
    clearAuth();
    queryClient.clear();
    closeSidebar();

    navigate("/login", {
      replace: true,
    });
  };


  return (
    <div dir="rtl" className="min-h-screen bg-surface">

      {/* Mobile backdrop */}

      {sidebarOpen && (
        <button
          type="button"
          aria-label="بستن منو"
          onClick={closeSidebar}
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
        />
      )}


      {/* Sidebar */}

      <aside
        className={`fixed inset-y-0 right-0 z-50 flex h-screen w-72 flex-col bg-white shadow-[0_1px_8px_rgba(0,0,0,0.04)] transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen
            ? "translate-x-0"
            : "translate-x-full"
        }`}
      >

        {/* Logo */}

        <div className="flex h-16 shrink-0 items-center gap-2 bg-white px-6">

          <span className="material-symbols-outlined text-3xl text-primary">
            bolt
          </span>

          <div className="flex flex-col">

            <span className="text-lg font-bold tracking-tight text-primary">
              لِول‌آپ
            </span>

            <span className="text-[11px] text-on-surface-variant">
              هر روز بهتر از دیروز
            </span>

          </div>


          {/* Mobile close */}

          <button
            type="button"
            onClick={closeSidebar}
            aria-label="بستن منو"
            className="mr-auto rounded-lg p-2 text-on-surface-variant hover:bg-surface-container lg:hidden"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>

        </div>


        {/* Navigation */}

        <div className="flex-1 overflow-y-auto px-2 py-2">

          <nav
            className="space-y-1"
            aria-label="منوی اصلی"
          >

            {navigationItems.map((item) =>
              item.to ? (

                <NavLink
                  key={item.label}
                  to={item.to}
                  end
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm transition-colors ${
                      isActive
                        ? "bg-primary-container font-semibold text-on-primary-container"
                        : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    }`
                  }
                >

                  <span className="material-symbols-outlined text-xl">
                    {item.icon}
                  </span>

                  <span>
                    {item.label}
                  </span>

                </NavLink>

              ) : (

                <div
                  key={item.label}
                  aria-disabled="true"
                  title="این بخش هنوز پیاده‌سازی نشده است"
                  className="flex cursor-not-allowed items-center gap-2 rounded-xl px-4 py-2.5 text-sm text-on-surface-variant/80"
                >

                  <span className="material-symbols-outlined text-xl">
                    {item.icon}
                  </span>

                  <span>
                    {item.label}
                  </span>

                </div>

              )
            )}

          </nav>

        </div>


        {/* User profile and actions */}

        <div className="m-2 flex shrink-0 items-center justify-between rounded-xl bg-surface-container-low p-2">

          {/* Clickable profile */}

          <Link
            to="/profile"
            onClick={closeSidebar}
            title="مشاهده پروفایل"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1"
          >

            {/* Avatar */}

            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-fixed text-sm font-bold text-primary">

              <span>
                {initials || "U"}
              </span>

              {avatarUrl && (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              )}

            </div>


            <div className="flex min-w-0 flex-col">

              <span className="truncate text-sm font-semibold text-on-surface">
                {displayName}
              </span>

              <span className="truncate text-[11px] font-medium text-secondary">
                {secondaryText}
              </span>

            </div>

          </Link>


          {/* Settings and logout */}

          <div className="flex shrink-0 items-center gap-1">

            <Link
              to="/profile?tab=settings"
              onClick={closeSidebar}
              title="تنظیمات"
              aria-label="تنظیمات"
              className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
            >

              <span className="material-symbols-outlined text-lg">
                settings
              </span>

            </Link>


            <button
              type="button"
              onClick={handleLogout}
              title="خروج از حساب"
              aria-label="خروج از حساب"
              className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-red-50 hover:text-error"
            >

              <span className="material-symbols-outlined text-lg">
                logout
              </span>

            </button>

          </div>

        </div>

      </aside>


      {/* Main content */}

      <div className="min-h-screen lg:mr-72">

        {/* Mobile header */}

        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-surface-highest bg-white/90 px-4 backdrop-blur-xl lg:hidden">

          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="باز کردن منو"
            className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container"
          >

            <span className="material-symbols-outlined">
              menu
            </span>

          </button>


          <span className="font-bold text-primary">
            لِول‌آپ
          </span>


          <Link
            to="/profile"
            aria-label="پروفایل من"
            className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container"
          >

            <span className="material-symbols-outlined">
              account_circle
            </span>

          </Link>

        </header>


        {/* Page content */}

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">

          <Outlet />

        </main>

      </div>

    </div>
  );
}

export default MainLayout;
