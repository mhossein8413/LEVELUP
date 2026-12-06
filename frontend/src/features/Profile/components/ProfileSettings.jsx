
import { useEffect, useState } from "react";
import { usePreferences } from "../hooks/usePreferences";
import { useUpdatePreferences } from "../hooks/useUpdatePreferences";
import ChangePasswordForm from "./ChangePasswordForm";

const INITIAL_PREFERENCES = {
  profile_visibility: "friends",
  show_on_leaderboard: true,
  allow_friend_requests: true,
  show_activity: true,
  language: "fa",
  theme: "system",
  notifications_push_enabled: true,
  notifications_sms_enabled: false,
  weekly_email_report_enabled: true,
};

const visibilityOptions = [
  { value: "public", label: "عمومی", icon: "public" },
  { value: "friends", label: "دوستان", icon: "group" },
  { value: "private", label: "خصوصی", icon: "lock" },
];

const themeOptions = [
  { value: "light", label: "روشن", icon: "light_mode" },
  { value: "dark", label: "تیره", icon: "dark_mode" },
  { value: "system", label: "سیستم", icon: "desktop_windows" },
];

function SettingCard({ title, description, icon, children }) {
  return (
    <section className="aspect-square w-full min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white p-3 shadow-sm transition-shadow hover:shadow-md sm:p-4">
      <div className="flex h-full flex-col">
        <header className="mb-3 flex shrink-0 items-center gap-2 border-b border-slate-100 pb-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <span className="material-symbols-outlined text-xl">
              {icon}
            </span>
          </div>

          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-slate-800 sm:text-base">
              {title}
            </h3>

            <p className="mt-0.5 line-clamp-2 text-[10px] leading-4 text-slate-500 sm:text-xs">
              {description}
            </p>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col justify-around gap-2">
          {children}
        </div>
      </div>
    </section>
  );
}

function SettingSwitch({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
        checked ? "bg-indigo-600" : "bg-slate-300"
      }`}
    >
      <span
        className={`absolute top-[3px] h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-all ${
          checked ? "right-[3px]" : "right-[19px]"
        }`}
      />
    </button>
  );
}

function ToggleTile({ title, icon, checked, onChange }) {
  return (
    <div className="flex min-w-0 flex-col items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2 text-center">
      <span className="material-symbols-outlined text-xl text-indigo-600">
        {icon}
      </span>

      <span className="min-h-8 text-[10px] font-semibold leading-4 text-slate-700 sm:text-xs">
        {title}
      </span>

      <SettingSwitch
        checked={Boolean(checked)}
        onChange={onChange}
      />
    </div>
  );
}

function SelectTile({ selected, icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex aspect-square min-w-0 flex-col items-center justify-center gap-2 rounded-xl border p-1.5 transition-all ${
        selected
          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
          : "border-slate-200 bg-white text-slate-500 hover:border-indigo-200"
      }`}
    >
      <span className="material-symbols-outlined text-xl sm:text-2xl">
        {icon}
      </span>

      <span className="text-[10px] font-bold sm:text-xs">
        {label}
      </span>
    </button>
  );
}

function getErrorMessage(error) {
  const responseData = error?.response?.data;

  if (responseData?.errors) {
    return Object.values(responseData.errors)
      .flat()
      .join(" ");
  }

  return (
    responseData?.message ||
    error?.message ||
    "خطایی هنگام ذخیره تنظیمات رخ داد."
  );
}

export default function ProfileSettings() {
  const {
    data: preferences,
    isLoading,
    isError,
    error,
    refetch,
  } = usePreferences();

  const updatePreferences = useUpdatePreferences();

  const [formData, setFormData] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (preferences) {
      setFormData({
        ...INITIAL_PREFERENCES,
        ...preferences,
      });
    }
  }, [preferences]);

  const handleChange = (field, value) => {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));

    setSuccessMessage("");
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    if (!formData) return;

    setSuccessMessage("");

    updatePreferences.mutate(formData, {
      onSuccess: (data) => {
        setSuccessMessage(
          data.message || "تنظیمات با موفقیت ذخیره شد."
        );
      },
    });
  };

  if (isLoading) {
    return (
      <div className="flex min-h-60 items-center justify-center rounded-2xl bg-white">
        <span className="material-symbols-outlined animate-spin text-4xl text-indigo-600">
          progress_activity
        </span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-red-100 bg-white p-6">
        <p className="text-sm text-red-600">
          {getErrorMessage(error)}
        </p>

        <button
          type="button"
          onClick={() => refetch()}
          className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          تلاش مجدد
        </button>
      </div>
    );
  }

  if (!formData) return null;

  return (
    <div className="space-y-5">
      {/* Security - Change Password */}
      <ChangePasswordForm />

      {/* Preferences Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Three square settings cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {/* Privacy */}
          <SettingCard
            title="حریم خصوصی"
            description="مدیریت نمایش اطلاعات حساب"
            icon="admin_panel_settings"
          >
            <div>
              <p className="mb-2 text-xs font-bold text-slate-600">
                نمایش پروفایل
              </p>

              <div className="grid grid-cols-3 gap-2">
                {visibilityOptions.map((option) => (
                  <SelectTile
                    key={option.value}
                    selected={
                      formData.profile_visibility === option.value
                    }
                    icon={option.icon}
                    label={option.label}
                    onClick={() =>
                      handleChange("profile_visibility", option.value)
                    }
                  />
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold text-slate-600">
                سایر دسترسی‌ها
              </p>

              <div className="grid grid-cols-3 gap-2">
                <ToggleTile
                  title="رتبه‌بندی"
                  icon="leaderboard"
                  checked={formData.show_on_leaderboard}
                  onChange={(value) =>
                    handleChange("show_on_leaderboard", value)
                  }
                />

                <ToggleTile
                  title="درخواست دوستی"
                  icon="group_add"
                  checked={formData.allow_friend_requests}
                  onChange={(value) =>
                    handleChange("allow_friend_requests", value)
                  }
                />

                <ToggleTile
                  title="نمایش فعالیت"
                  icon="visibility"
                  checked={formData.show_activity}
                  onChange={(value) =>
                    handleChange("show_activity", value)
                  }
                />
              </div>
            </div>
          </SettingCard>

          {/* Appearance */}
          <SettingCard
            title="ظاهر و شخصی‌سازی"
            description="انتخاب پوسته برنامه"
            icon="palette"
          >
            <div>
              <p className="mb-2 text-xs font-bold text-slate-600">
                حالت نمایش
              </p>

              <div className="grid grid-cols-3 gap-2">
                {themeOptions.map((option) => (
                  <SelectTile
                    key={option.value}
                    selected={formData.theme === option.value}
                    icon={option.icon}
                    label={option.label}
                    onClick={() =>
                      handleChange("theme", option.value)
                    }
                  />
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-xl text-indigo-600">
                    translate
                  </span>

                  <span className="text-xs font-semibold text-slate-700">
                    زبان برنامه
                  </span>
                </div>

                <span className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600">
                  {formData.language === "fa"
                    ? "فارسی"
                    : formData.language}
                </span>
              </div>
            </div>
          </SettingCard>

          {/* Notifications */}
          <SettingCard
            title="تنظیمات اعلان‌ها"
            description="مدیریت روش‌های اطلاع‌رسانی"
            icon="notifications_active"
          >
            <div>
              <p className="mb-2 text-xs font-bold text-slate-600">
                روش دریافت اعلان
              </p>

              <div className="grid grid-cols-3 gap-2">
                <ToggleTile
                  title="اعلان پوش"
                  icon="notifications"
                  checked={formData.notifications_push_enabled}
                  onChange={(value) =>
                    handleChange("notifications_push_enabled", value)
                  }
                />

                <ToggleTile
                  title="پیامک"
                  icon="sms"
                  checked={formData.notifications_sms_enabled}
                  onChange={(value) =>
                    handleChange("notifications_sms_enabled", value)
                  }
                />

                <ToggleTile
                  title="گزارش ایمیلی"
                  icon="mail"
                  checked={formData.weekly_email_report_enabled}
                  onChange={(value) =>
                    handleChange("weekly_email_report_enabled", value)
                  }
                />
              </div>
            </div>

            <p className="text-center text-[10px] leading-5 text-slate-400">
              تنظیمات اعلان‌ها برای حساب کاربری شما ذخیره می‌شوند.
            </p>
          </SettingCard>
        </div>

        {/* Save */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {successMessage && (
              <p className="flex items-center gap-2 text-sm font-medium text-green-600">
                <span className="material-symbols-outlined text-lg">
                  check_circle
                </span>
                {successMessage}
              </p>
            )}

            {updatePreferences.isError && (
              <p className="text-sm text-red-600">
                {getErrorMessage(updatePreferences.error)}
              </p>
            )}

            {!successMessage && !updatePreferences.isError && (
              <p className="text-xs text-slate-500">
                پس از تغییر گزینه‌ها، تنظیمات را ذخیره کن.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={updatePreferences.isPending}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-7 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-lg">
              {updatePreferences.isPending
                ? "progress_activity"
                : "save"}
            </span>

            {updatePreferences.isPending
              ? "در حال ذخیره..."
              : "ذخیره تنظیمات"}
          </button>
        </div>
      </form>
    </div>
  );
}
