import { useState } from "react";
import { Link } from "react-router-dom";

const FEED_FILTERS = [
  { id: "all", label: "همه دوستان", icon: "group" },
  { id: "groups", label: "حلقه‌های عضو من", icon: "groups" },
  { id: "achievements", label: "دستاوردها", icon: "workspace_premium" },
  { id: "challenges", label: "چالش‌های مشترک", icon: "flag" },
];

const POST_CONTEXTS = [
  { id: "goal", label: "اتصال به هدف", icon: "track_changes" },
  { id: "challenge", label: "تگ چالش", icon: "flag" },
  { id: "focus", label: "سشن تمرکز", icon: "timer" },
];

function Icon({ children, className = "" }) {
  return (
    <span className={`material-symbols-outlined ${className}`}>
      {children}
    </span>
  );
}

function StatusPill({ children }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container px-3 py-1 text-xs font-medium text-on-surface-variant">
      <span className="h-1.5 w-1.5 rounded-full bg-outline" />
      {children}
    </span>
  );
}

function MetricCard({ icon, label }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/10 p-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
        <Icon className="text-xl">{icon}</Icon>
      </div>

      <div className="min-w-0">
        <p className="text-xs text-primary-fixed">{label}</p>
        <p className="mt-1 text-lg font-bold">—</p>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title, action }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="text-2xl text-primary">{icon}</Icon>

        <h2 className="truncate text-base font-bold text-on-surface">
          {title}
        </h2>
      </div>

      {action}
    </div>
  );
}

function EmptyFeed({ activeFilter }) {
  const descriptions = {
    all: "وقتی دوستان شما فعالیتی را به اشتراک بگذارند، اینجا نمایش داده می‌شود.",
    groups: "فعالیت‌های عمومی گروه‌هایی که عضو آن‌ها هستید در این قسمت قرار می‌گیرند.",
    achievements: "دستاوردهای به‌اشتراک‌گذاشته‌شده دوستان در این قسمت نمایش داده می‌شوند.",
    challenges: "پیشرفت چالش‌هایی که با دوستانتان دنبال می‌کنید در اینجا دیده می‌شود.",
  };

  return (
    <div className="rounded-2xl border border-dashed border-outline/30 bg-white px-5 py-12 text-center shadow-sm">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-fixed text-primary">
        <Icon className="text-3xl">dynamic_feed</Icon>
      </div>

      <h3 className="mt-4 text-base font-bold text-on-surface">
        هنوز فعالیتی برای نمایش وجود ندارد
      </h3>

      <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-on-surface-variant">
        {descriptions[activeFilter]}
      </p>

      <div className="mx-auto mt-5 max-w-lg">
        <StatusPill>
          دریافت پست‌ها پس از اتصال API فعال می‌شود
        </StatusPill>
      </div>
    </div>
  );
}

function PostComposer() {
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState("friends");
  const [selectedContexts, setSelectedContexts] = useState([]);
  const [feedback, setFeedback] = useState("");

  const trimmedContent = content.trim();

  const toggleContext = (contextId) => {
    setSelectedContexts((current) =>
      current.includes(contextId)
        ? current.filter((item) => item !== contextId)
        : [...current, contextId]
    );
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    if (!trimmedContent) {
      setFeedback("ابتدا متن پیشرفت خود را بنویسید.");
      return;
    }

    setFeedback(
      "پیش‌نویس شما آماده است، اما هنوز منتشر نشده است. انتشار پست به API جریان اجتماعی نیاز دارد."
    );
  };

  const handleCopyDraft = async () => {
    if (!trimmedContent) {
      setFeedback("متنی برای کپی کردن وجود ندارد.");
      return;
    }

    try {
      await navigator.clipboard.writeText(content);
      setFeedback("متن پیش‌نویس کپی شد.");
    } catch {
      setFeedback("امکان کپی خودکار وجود ندارد. متن را دستی انتخاب کنید.");
    }
  };

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-on-surface">
            اشتراک‌گذاری پیشرفت
          </h2>

          <p className="mt-1 text-xs leading-6 text-on-surface-variant">
            یک قدم مثبت از مسیر امروزت را با دیگران به اشتراک بگذار.
          </p>
        </div>

        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-primary">
          <Icon className="text-2xl">edit_note</Icon>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <textarea
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            setFeedback("");
          }}
          maxLength={1000}
          rows={4}
          placeholder="امروز چه پیشرفتی داشتی؟ تجربه یا دستاوردت را بنویس..."
          aria-label="متن پیش‌نویس پست"
          className="w-full resize-y rounded-xl border border-outline/15 bg-surface-container-low p-4 text-sm leading-7 text-on-surface outline-none transition placeholder:text-outline focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-on-surface-variant">
            {content.length.toLocaleString("fa-IR")} از ۱۰۰۰ کاراکتر
          </span>

          <button
            type="button"
            onClick={() => {
              setContent("");
              setSelectedContexts([]);
              setFeedback("");
            }}
            disabled={!content && selectedContexts.length === 0}
            className="text-xs font-semibold text-on-surface-variant transition hover:text-error disabled:opacity-40"
          >
            پاک کردن پیش‌نویس
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-on-surface-variant">
            زمینه فعالیت
          </p>

          <div className="flex flex-wrap gap-2">
            {POST_CONTEXTS.map((context) => {
              const selected = selectedContexts.includes(context.id);

              return (
                <button
                  key={context.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleContext(context.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                    selected
                      ? "bg-primary-fixed text-primary"
                      : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                  }`}
                >
                  <Icon className="text-lg">{context.icon}</Icon>
                  {context.label}
                </button>
              );
            })}
          </div>

          {selectedContexts.length > 0 && (
            <p className="text-xs leading-6 text-on-surface-variant">
              زمینه‌های انتخاب‌شده فقط در پیش‌نویس محلی نگهداری می‌شوند و هنوز
              به هدف، چالش یا سشن واقعی متصل نشده‌اند.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-outline/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-sm text-on-surface-variant">
            <Icon className="text-xl">shield</Icon>

            <span>مخاطبان پیش‌نویس:</span>

            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
              className="rounded-lg bg-surface-container px-2 py-2 text-xs font-semibold text-on-surface outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="friends">دوستان</option>
              <option value="private">فقط خودم</option>
              <option value="public">عمومی</option>
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyDraft}
              disabled={!trimmedContent}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant transition hover:bg-surface-container-high disabled:opacity-40"
            >
              <Icon className="text-lg">content_copy</Icon>
              کپی متن
            </button>

            <button
              type="submit"
              disabled={!trimmedContent}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-40"
            >
              پیش‌نمایش انتشار
              <Icon className="text-lg">send</Icon>
            </button>
          </div>
        </div>

        {feedback && (
          <p
            role="status"
            className="rounded-xl bg-surface-container-low p-3 text-xs leading-6 text-on-surface-variant"
          >
            {feedback}
          </p>
        )}

        <div className="flex items-start gap-2 rounded-xl bg-primary-fixed/40 p-3 text-xs leading-6 text-on-primary-fixed-variant">
          <Icon className="mt-0.5 shrink-0 text-lg">info</Icon>

          <p>
            سطح دسترسی انتخابی فعلاً فقط برای پیش‌نویس است. هیچ پستی ذخیره یا
            برای دیگران ارسال نمی‌شود تا سرویس انتشار و کنترل حریم خصوصی
            پیاده‌سازی شود.
          </p>
        </div>
      </form>
    </section>
  );
}

function FeedFilters({ activeFilter, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {FEED_FILTERS.map((filter) => {
        const active = activeFilter === filter.id;

        return (
          <button
            key={filter.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(filter.id)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
              active
                ? "bg-primary text-white shadow-sm"
                : "bg-white text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            <Icon className="text-lg">{filter.icon}</Icon>
            {filter.label}
          </button>
        );
      })}
    </div>
  );
}

function AccountabilityCard() {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <SectionTitle
        icon="handshake"
        title="همراهان تعهد متقابل"
      />

      <p className="mt-3 text-sm leading-7 text-on-surface-variant">
        دوستانی که در مسیر عادت‌ها و هدف‌های مشترک همراه شما هستند، در این
        بخش دیده می‌شوند.
      </p>

      <div className="mt-4 rounded-xl bg-surface-container-low px-4 py-5 text-center">
        <Icon className="text-3xl text-outline">group_add</Icon>

        <p className="mt-2 text-sm font-semibold text-on-surface">
          هنوز همراهی برای نمایش وجود ندارد
        </p>

        <p className="mt-1 text-xs leading-6 text-on-surface-variant">
          فهرست همراهان پس از اتصال سرویس دوستان دریافت می‌شود.
        </p>
      </div>

      <Link
        to="/friends-and-groups"
        className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-primary-fixed px-3 py-2.5 text-xs font-semibold text-primary transition hover:bg-primary hover:text-white"
      >
        <Icon className="text-lg">group_add</Icon>
        رفتن به دوستان و گروه‌ها
      </Link>
    </section>
  );
}

function InspirationCard() {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <SectionTitle
        icon="format_quote"
        title="یادآوری امروز"
      />

      <div className="mt-4 space-y-3">
        <div className="rounded-xl border-r-4 border-primary bg-surface-container-low p-3">
          <p className="text-sm leading-7 text-on-surface">
            لازم نیست هر روز عالی باشی؛ کافی است قدم کوچکی در مسیر درست برداری.
          </p>

          <p className="mt-2 text-xs font-semibold text-primary">
            پیام انگیزشی LEVEL UP
          </p>
        </div>

        <div className="rounded-xl border-r-4 border-secondary bg-surface-container-low p-3">
          <p className="text-sm leading-7 text-on-surface">
            پیشرفت پایدار از استمرار ساخته می‌شود، نه از مقایسه با دیگران.
          </p>

          <p className="mt-2 text-xs font-semibold text-secondary">
            پیام انگیزشی LEVEL UP
          </p>
        </div>
      </div>
    </section>
  );
}

function PrivacyCard() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary-container to-primary p-5 text-white shadow-sm">
      <div className="pointer-events-none absolute -left-12 -top-12 h-36 w-36 rounded-full bg-white/10 blur-2xl" />

      <div className="relative">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
          <Icon className="text-2xl">shield_person</Icon>
        </div>

        <h3 className="mt-4 text-base font-bold">
          حریم خصوصی فعالیت‌ها
        </h3>

        <p className="mt-2 text-sm leading-7 text-white/85">
          پیش از به‌اشتراک‌گذاری پیشرفت‌ها، تنظیمات نمایش پروفایل و فعالیت‌های
          خود را بررسی کنید.
        </p>

        <Link
          to="/profile?tab=settings"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-primary transition hover:bg-primary-fixed"
        >
          بررسی تنظیمات حریم خصوصی
          <Icon className="text-lg">arrow_back</Icon>
        </Link>
      </div>
    </section>
  );
}

function CommunityGuideline() {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-surface-container-low p-4">
      <Icon className="mt-0.5 shrink-0 text-xl text-secondary">
        spa
      </Icon>

      <p className="text-xs leading-7 text-on-surface-variant">
        در جامعه LEVEL UP، هدف از اشتراک‌گذاری فعالیت‌ها حمایت و الهام‌بخشیدن
        به یکدیگر است. احترام به حریم خصوصی و پرهیز از مقایسه ناسالم همیشه
        اولویت دارد.
      </p>
    </div>
  );
}

function SocialFeedPage() {
  const [activeFilter, setActiveFilter] = useState("all");

  return (
    <div dir="rtl" className="space-y-6">
      {/* Header */}
      <section className="relative overflow-hidden rounded-2xl bg-white p-5 shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -left-12 -top-12 h-48 w-48 rounded-full bg-primary-fixed/40 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-12 right-1/3 h-40 w-40 rounded-full bg-secondary-container/30 blur-3xl" />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-fixed text-primary">
              <Icon className="text-3xl">diversity_1</Icon>
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-secondary-container/40 px-2.5 py-1 text-xs font-semibold text-secondary">
                  فضای همراهی مثبت
                </span>

                <StatusPill>
                  فید اجتماعی هنوز متصل نیست
                </StatusPill>
              </div>

              <h1 className="text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl">
                دیوار دستاوردها و همراهی جمعی
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-7 text-on-surface-variant">
                رشد پایدار با حمایت یکدیگر؛ هر قدم کوچک شایسته توجه و انرژی
                مثبت است.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 rounded-xl bg-surface-container-low px-4 py-3">
            <Icon className="text-2xl text-primary">
              volunteer_activism
            </Icon>

            <div>
              <p className="text-xs text-on-surface-variant">
                انرژی ارسالی امروز
              </p>

              <p className="mt-1 font-bold text-on-surface">—</p>
            </div>
          </div>
        </div>
      </section>

      {/* Main layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Feed */}
        <main className="flex min-w-0 flex-col gap-5 lg:col-span-8">
          <PostComposer />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-on-surface">
                جریان فعالیت دوستان
              </h2>

              <StatusPill>
                پست‌ها از سرور دریافت نمی‌شوند
              </StatusPill>
            </div>

            <FeedFilters
              activeFilter={activeFilter}
              onChange={setActiveFilter}
            />
          </div>

          <EmptyFeed activeFilter={activeFilter} />

          <div className="rounded-2xl border border-outline/15 bg-white p-4">
            <div className="flex items-start gap-3">
              <Icon className="mt-0.5 text-xl text-primary">
                info
              </Icon>

              <div>
                <h3 className="text-sm font-bold text-on-surface">
                  تعاملات اجتماعی هنوز فعال نیستند
                </h3>

                <p className="mt-1 text-xs leading-6 text-on-surface-variant">
                  نمایش پست‌ها، واکنش‌ها، دیدگاه‌ها و شمارنده‌های واقعی به
                  سرویس جریان اجتماعی نیاز دارد. به همین دلیل هیچ فعالیت
                  نمونه‌ای در این صفحه نمایش داده نمی‌شود.
                </p>
              </div>
            </div>
          </div>
        </main>

        {/* Sidebar */}
        <aside className="flex flex-col gap-5 lg:col-span-4">
          <AccountabilityCard />

          <InspirationCard />

          <PrivacyCard />

          <CommunityGuideline />
        </aside>
      </div>
    </div>
  );
}

export default SocialFeedPage;