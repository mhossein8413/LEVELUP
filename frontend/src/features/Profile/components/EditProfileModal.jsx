
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useUpdateProfile } from "../hooks/useUpdateProfile";

const EMPTY_FORM = {
  display_name: "",
  bio: "",
  timezone: "UTC",
};

function EditProfileModal({ open, profile, onClose }) {
  const [form, setForm] = useState(EMPTY_FORM);

  const updateMutation = useUpdateProfile();

  const isSaving = updateMutation.isPending;

  // Load current profile values whenever modal opens
  useEffect(() => {
    if (!open) return;

    setForm({
      display_name: profile?.display_name ?? "",
      bio: profile?.bio ?? "",
      timezone: profile?.timezone || "UTC",
    });

    updateMutation.reset();
  }, [open, profile]);

  // Lock background scroll and support Escape
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isSaving) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, isSaving, onClose]);

  if (!open) return null;

  const updateField = (name, value) => {
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      await updateMutation.mutateAsync({
        display_name: form.display_name.trim(),
        bio: form.bio.trim(),
        timezone: form.timezone.trim(),
      });

      onClose();
    } catch {
      // Keep modal open and show backend error.
    }
  };

  const responseError = updateMutation.error?.response?.data;

  const errorMessage =
    responseError?.message ||
    updateMutation.error?.message ||
    "";

  const fieldErrors = responseError?.errors || {};

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] isolate flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-title"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !isSaving
        ) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">

        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-surface-highest p-5">

          <div className="flex items-center gap-3">

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-fixed text-primary">
              <span className="material-symbols-outlined text-2xl">
                edit
              </span>
            </div>

            <div>
              <h2
                id="edit-profile-title"
                className="font-bold text-on-surface"
              >
                ویرایش مشخصات
              </h2>

              <p className="mt-1 text-xs text-outline">
                اطلاعات نمایشی پروفایل خود را ویرایش کنید.
              </p>
            </div>

          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="بستن پنجره"
            className="rounded-lg p-2 text-outline transition hover:bg-surface-low disabled:opacity-40"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>

        </header>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-5 overflow-y-auto p-5 sm:p-6"
        >

          {/* Display name */}
          <div className="space-y-2">

            <label
              htmlFor="profile-display-name"
              className="block text-sm font-semibold text-on-surface"
            >
              نام نمایشی
            </label>

            <div className="relative">
              <span className="material-symbols-outlined absolute right-3.5 top-1/2 -translate-y-1/2 text-outline">
                person
              </span>

              <input
                id="profile-display-name"
                type="text"
                dir="rtl"
                value={form.display_name}
                onChange={(event) =>
                  updateField("display_name", event.target.value)
                }
                maxLength={100}
                placeholder="نام نمایشی شما"
                className="w-full rounded-xl bg-surface-low py-3 pr-12 pl-4 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {fieldErrors.display_name && (
              <p className="text-xs text-red-600">
                {fieldErrors.display_name[0]}
              </p>
            )}

          </div>

          {/* Bio */}
          <div className="space-y-2">

            <label
              htmlFor="profile-bio"
              className="block text-sm font-semibold text-on-surface"
            >
              درباره من
            </label>

            <textarea
              id="profile-bio"
              value={form.bio}
              onChange={(event) =>
                updateField("bio", event.target.value)
              }
              rows={4}
              placeholder="کمی درباره خودت و علایقت بنویس..."
              className="w-full resize-y rounded-xl bg-surface-low p-4 text-sm leading-7 outline-none transition focus:bg-white focus:ring-2 focus:ring-primary/20"
            />

            <p className="text-left text-xs text-outline">
              {form.bio.length} کاراکتر
            </p>

            {fieldErrors.bio && (
              <p className="text-xs text-red-600">
                {fieldErrors.bio[0]}
              </p>
            )}

          </div>

          {/* Timezone */}
          <div className="space-y-2">

            <label
              htmlFor="profile-timezone"
              className="block text-sm font-semibold text-on-surface"
            >
              منطقه زمانی
            </label>

            <div className="relative">

              <span className="material-symbols-outlined absolute right-3.5 top-1/2 -translate-y-1/2 text-outline">
                schedule
              </span>

              <input
                id="profile-timezone"
                type="text"
                dir="ltr"
                value={form.timezone}
                onChange={(event) =>
                  updateField("timezone", event.target.value)
                }
                maxLength={100}
                required
                placeholder="Asia/Tehran"
                className="w-full rounded-xl bg-surface-low py-3 pr-12 pl-4 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-primary/20"
              />

            </div>

            <p className="text-xs text-outline">
              مثال: Asia/Tehran
            </p>

            {fieldErrors.timezone && (
              <p className="text-xs text-red-600">
                {fieldErrors.timezone[0]}
              </p>
            )}

          </div>

          {/* API error */}
          {errorMessage && (
            <div
              className="rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-700"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {/* Actions */}
          <footer className="flex flex-col-reverse gap-3 border-t border-surface-highest pt-5 sm:flex-row sm:justify-end">

            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-xl bg-surface-low px-5 py-3 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high disabled:opacity-50"
            >
              انصراف
            </button>

            <button
              type="submit"
              disabled={isSaving || !form.timezone.trim()}
              className="flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
            >

              {isSaving ? (
                <>
                  <span className="material-symbols-outlined animate-spin">
                    progress_activity
                  </span>

                  در حال ذخیره...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined">
                    save
                  </span>

                  ذخیره تغییرات
                </>
              )}

            </button>

          </footer>

        </form>

      </div>
    </div>,
    document.body
  );
}

export default EditProfileModal;
