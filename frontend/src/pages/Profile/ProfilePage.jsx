import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";

import { useProfile } from "../../features/Profile/hooks/useProfile";
import { useCategories } from "../../features/Profile/hooks/useCategories";
import { useUserInterests } from "../../features/Profile/hooks/useUserInterests";
import { useSaveUserInterests } from "../../features/Profile/hooks/useSaveUserInterests";

import ProfileIdentityCard from "../../features/Profile/components/ProfileIdentityCard";
import ProfileStats from "../../features/Profile/components/ProfileStats";
import ProfileTabs from "../../features/Profile/components/ProfileTabs";
import InterestsSelector from "../../features/Profile/components/InterestsSelector";
import ProfileSettings from "../../features/Profile/components/ProfileSettings";

import Alert from "../../components/ui/Alert";

const PROFILE_TAB_IDS = [
  "overview",
  "challenges",
  "settings",
  "interests",
];

function getTabFromSearchParams(searchParams) {
  const requestedTab = searchParams.get("tab");

  return PROFILE_TAB_IDS.includes(requestedTab)
    ? requestedTab
    : "overview";
}

function ProfilePage() {
  // Read the profile tab from the URL so the sidebar settings link works.
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() =>
    getTabFromSearchParams(searchParams)
  );

  // API queries
  const profileQuery = useProfile();
  const categoriesQuery = useCategories();
  const interestsQuery = useUserInterests();
  const saveMutation = useSaveUserInterests();

  // Interests states
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectionInitialized, setSelectionInitialized] = useState(false);
  const [interestsModalOpen, setInterestsModalOpen] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  // API data
  const savedInterests = interestsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];

  // Keep the selected tab in sync when the URL changes (including browser back/forward).
  useEffect(() => {
    const nextTab = getTabFromSearchParams(searchParams);

    setActiveTab((currentTab) =>
      currentTab === nextTab ? currentTab : nextTab
    );
  }, [searchParams]);

  // Update the URL whenever the user changes the profile tab.
  const handleTabChange = (tab) => {
    if (!PROFILE_TAB_IDS.includes(tab)) return;

    setActiveTab(tab);

    const nextSearchParams = new URLSearchParams(searchParams);

    if (tab === "overview") {
      nextSearchParams.delete("tab");
    } else {
      nextSearchParams.set("tab", tab);
    }

    setSearchParams(nextSearchParams, { replace: true });
  };

  // Initialize saved interests
  useEffect(() => {
    if (interestsQuery.isSuccess && !selectionInitialized) {
      setSelectedIds(
        savedInterests.map((item) => String(item.id))
      );

      setSelectionInitialized(true);
    }
  }, [
    interestsQuery.isSuccess,
    savedInterests,
    selectionInitialized,
  ]);

  // Lock body scroll when interests modal is open
  useEffect(() => {
    if (!interestsModalOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape" && !saveMutation.isPending) {
        setInterestsModalOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [interestsModalOpen, saveMutation.isPending]);

  // Compare current and saved selections
  const savedIds = savedInterests
    .map((item) => String(item.id))
    .sort();

  const currentIds = [...selectedIds].sort();

  const isDirty =
    savedIds.length !== currentIds.length ||
    savedIds.some((id, index) => id !== currentIds[index]);

  // Toggle interest
  const handleToggle = (categoryId) => {
    setSaveError("");
    setSaveSuccess("");

    setSelectedIds((previous) => {
      if (previous.includes(categoryId)) {
        return previous.filter((id) => id !== categoryId);
      }

      return [...previous, categoryId];
    });
  };

  // Open interests modal
  const openInterestsModal = () => {
    setSaveError("");
    setSaveSuccess("");
    setSelectedIds(savedIds);
    setInterestsModalOpen(true);
  };

  // Save interests
  const handleSaveInterests = async () => {
    setSaveError("");
    setSaveSuccess("");

    try {
      const interests = await saveMutation.mutateAsync(selectedIds);

      setSelectedIds(
        interests.map((item) => String(item.id))
      );

      setSaveSuccess("علاقه‌مندی‌های شما با موفقیت ذخیره شدند.");

      // Close modal only after successful save
      setInterestsModalOpen(false);
    } catch (error) {
      setSaveError(
        error.response?.data?.message ||
          error.message ||
          "ذخیره علاقه‌مندی‌ها ناموفق بود."
      );
    }
  };

  // Loading profile
  if (profileQuery.isLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <span className="material-symbols-outlined animate-spin text-4xl text-primary">
          progress_activity
        </span>

        <p className="text-sm text-on-surface-variant">
          در حال دریافت اطلاعات پروفایل...
        </p>
      </div>
    );
  }

  // Profile error
  if (profileQuery.isError) {
    return (
      <div className="mx-auto max-w-3xl pt-10">
        <Alert type="error">
          {profileQuery.error?.response?.data?.message ||
            "دریافت اطلاعات پروفایل ناموفق بود."}
        </Alert>

        <button
          type="button"
          onClick={() => profileQuery.refetch()}
          className="mt-4 text-sm font-semibold text-primary underline"
        >
          تلاش مجدد
        </button>
      </div>
    );
  }

  const profileData = profileQuery.data;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      {/* Page heading */}
      <header className="space-y-2">
        <div className="flex items-center gap-2 text-primary">
          <span className="material-symbols-outlined">account_circle</span>
          <span className="text-xs font-semibold">حساب کاربری</span>
        </div>

        <h1 className="text-2xl font-extrabold text-on-surface">
          پروفایل من
        </h1>

        <p className="text-sm text-on-surface-variant">
          اطلاعات حساب و دستاوردهای خود را مشاهده و مدیریت کنید.
        </p>
      </header>

      {/* Profile identity */}
      <ProfileIdentityCard
        user={profileData.user}
        profile={profileData.profile}
      />

      {/* Profile statistics */}
      <ProfileStats />

      {/* Navigation */}
      <ProfileTabs
        activeTab={activeTab}
        onChange={handleTabChange}
      />

      {/* Tab contents */}
      <section className="min-h-[350px]">
        {/* Overview */}
        {activeTab === "overview" && (
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-2xl text-primary">
                query_stats
              </span>

              <h2 className="text-lg font-bold text-on-surface">
                خلاصه فعالیت‌ها و آمار
              </h2>
            </div>

            <p className="mt-3 text-sm leading-7 text-on-surface-variant">
              اطلاعات فعالیت‌ها، تقویم استمرار، اهداف و عادات کاربر در این بخش
              نمایش داده خواهند شد.
            </p>
          </div>
        )}

        {/* Completed challenges */}
        {activeTab === "challenges" && (
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-2xl text-primary">
                workspace_premium
              </span>

              <h2 className="text-lg font-bold text-on-surface">
                چالش‌های تکمیل‌شده
              </h2>
            </div>

            <p className="mt-3 text-sm leading-7 text-on-surface-variant">
              کارنامه چالش‌ها، مأموریت‌های موفق و دستاوردهای کاربر در این قسمت
              نمایش داده می‌شود.
            </p>
          </div>
        )}

        {/* Settings */}
        {activeTab === "settings" && <ProfileSettings />}

        {/* Interests */}
        {activeTab === "interests" && (
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-2xl text-primary">
                    favorite
                  </span>

                  <div>
                    <h2 className="text-lg font-bold text-on-surface">
                      علاقه‌مندی‌های من
                    </h2>

                    <p className="mt-1 text-xs text-on-surface-variant">
                      دسته‌بندی‌های مورد علاقه شما
                    </p>
                  </div>
                </div>

                <span className="rounded-full bg-primary-fixed px-3 py-1.5 text-xs font-bold text-primary">
                  {savedInterests.length} انتخاب
                </span>
              </div>

              {/* Loading */}
              {(categoriesQuery.isLoading || interestsQuery.isLoading) && (
                <p className="text-sm text-outline">
                  در حال دریافت علاقه‌مندی‌ها...
                </p>
              )}

              {/* Error */}
              {(categoriesQuery.isError || interestsQuery.isError) && (
                <Alert type="error">
                  دریافت علاقه‌مندی‌ها ناموفق بود.
                </Alert>
              )}

              {/* Selected interests */}
              {!categoriesQuery.isLoading &&
                !interestsQuery.isLoading &&
                !categoriesQuery.isError &&
                !interestsQuery.isError && (
                  <div className="flex flex-wrap gap-2">
                    {savedInterests.length > 0 ? (
                      savedInterests.map((interest) => (
                        <div
                          key={interest.id}
                          className="flex items-center gap-2 rounded-xl bg-primary-fixed/50 px-3 py-2 text-sm font-semibold text-primary"
                        >
                          <span className="material-symbols-outlined text-lg">
                            {interest.icon || "category"}
                          </span>

                          {interest.name}
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-outline">
                        هنوز علاقه‌مندی‌ای ثبت نکرده‌اید.
                      </p>
                    )}
                  </div>
                )}

              {/* Manage button */}
              <div className="flex justify-start border-t border-surface-highest pt-5">
                <button
                  type="button"
                  disabled={
                    categoriesQuery.isLoading ||
                    interestsQuery.isLoading ||
                    categoriesQuery.isError ||
                    interestsQuery.isError
                  }
                  onClick={openInterestsModal}
                  className="flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="material-symbols-outlined">edit</span>
                  مدیریت علاقه‌مندی‌ها
                </button>
              </div>

              {saveSuccess && (
                <Alert type="success">{saveSuccess}</Alert>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Interests modal */}
      {interestsModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="interests-modal-title"
            onMouseDown={(event) => {
              if (
                event.target === event.currentTarget &&
                !saveMutation.isPending
              ) {
                setInterestsModalOpen(false);
              }
            }}
          >
            <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-surface p-4 shadow-2xl sm:p-6">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h2
                    id="interests-modal-title"
                    className="text-lg font-bold text-on-surface"
                  >
                    مدیریت علاقه‌مندی‌ها
                  </h2>

                  <p className="mt-1 text-xs text-on-surface-variant">
                    دسته‌بندی‌های مورد علاقه خود را انتخاب کنید.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => setInterestsModalOpen(false)}
                  aria-label="بستن"
                  className="rounded-lg p-2 text-outline hover:bg-surface-container disabled:opacity-40"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <InterestsSelector
                categories={categories}
                selectedIds={selectedIds}
                onToggle={handleToggle}
                onSave={handleSaveInterests}
                isLoading={false}
                isSaving={saveMutation.isPending}
                saveError={saveError}
                saveSuccess=""
                isDirty={isDirty}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export default ProfilePage;