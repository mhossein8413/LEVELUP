const tabs = [
  { id: "overview", label: "خلاصه فعالیت‌ها و آمار" },
  { id: "challenges", label: "چالش‌های تکمیل‌شده" },
  { id: "settings", label: "تنظیمات و امنیت" },
  { id: "interests", label: "علاقه‌مندی‌های من" },
];

export default function ProfileTabs({ activeTab, onChange }) {
  return (
    <nav
      aria-label="بخش‌های پروفایل"
      className="w-full overflow-x-auto rounded-2xl border border-slate-200 bg-white"
    >
      <div className="flex min-w-max items-center gap-1 px-2">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`border-b-2 px-4 py-4 text-sm font-semibold transition-colors ${
                isActive
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}