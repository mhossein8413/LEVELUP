import { useEffect, useState } from "react";

const TABS = [
  { id: "groups", label: "گروه‌های من", icon: "groups" },
  { id: "friends", label: "لیست دوستان", icon: "group" },
  { id: "requests", label: "درخواست‌ها و دعوت‌ها", icon: "mark_email_unread" },
  { id: "explore", label: "کاوش گروه‌های عمومی", icon: "explore" },
];

const EMPTY_GROUPS = [];
const EMPTY_FRIENDS = [];
const EMPTY_REQUESTS = [];
const EMPTY_INVITATIONS = [];
const EMPTY_SUGGESTIONS = [];

function Icon({ children, className = "" }) {
  return (
    <span className={`material-symbols-outlined ${className}`}>
      {children}
    </span>
  );
}

function PrimaryButton({
  children,
  onClick,
  type = "button",
  disabled = false,
  className = "",
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

function SecondaryButton({
  children,
  onClick,
  type = "button",
  disabled = false,
  className = "",
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-surface-container px-4 py-2.5 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

function ServiceStatus({ children = "سرویس این بخش هنوز متصل نیست" }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container px-3 py-1 text-xs font-medium text-on-surface-variant">
      <span className="h-1.5 w-1.5 rounded-full bg-outline" />
      {children}
    </span>
  );
}

function EmptyState({
  icon = "inbox",
  title,
  description,
  actionLabel,
  onAction,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline/30 bg-surface-container-low/50 px-5 py-12 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-fixed text-primary">
        <Icon className="text-3xl">{icon}</Icon>
      </div>

      <h3 className="text-base font-bold text-on-surface">
        {title}
      </h3>

      <p className="mt-2 max-w-md text-sm leading-7 text-on-surface-variant">
        {description}
      </p>

      {actionLabel && onAction && (
        <PrimaryButton onClick={onAction} className="mt-5">
          {actionLabel}
        </PrimaryButton>
      )}
    </div>
  );
}

function SectionHeading({ title, description, action }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="flex items-center gap-2">
          <span className="h-6 w-1.5 rounded-full bg-primary" />
          <h2 className="text-lg font-bold text-on-surface">
            {title}
          </h2>
        </div>

        {description && (
          <p className="mt-1 text-sm leading-6 text-on-surface-variant">
            {description}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}

function MetricCard({ icon, label }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-white/10 p-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
        <Icon className="text-xl">{icon}</Icon>
      </div>

      <div className="min-w-0">
        <p className="text-xs text-primary-fixed">
          {label}
        </p>

        <p className="mt-1 text-lg font-bold">
          —
        </p>
      </div>
    </div>
  );
}

function Modal({ open, onClose, title, description, children }) {
  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4">
      <button
        type="button"
        aria-label="بستن پنجره"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-sm"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="friends-modal-title"
        className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="friends-modal-title"
              className="text-lg font-bold text-on-surface"
            >
              {title}
            </h2>

            {description && (
              <p className="mt-1 text-sm leading-6 text-on-surface-variant">
                {description}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-lg p-2 text-on-surface-variant transition hover:bg-surface-container"
          >
            <Icon>close</Icon>
          </button>
        </div>

        {children}
      </section>
    </div>
  );
}

function FormField({
  label,
  children,
  hint,
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-on-surface">
        {label}
      </label>

      {children}

      {hint && (
        <p className="text-xs leading-5 text-on-surface-variant">
          {hint}
        </p>
      )}
    </div>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  required = false,
  type = "text",
  maxLength,
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
      maxLength={maxLength}
      className="w-full rounded-xl border border-outline/20 bg-surface-container-low px-4 py-3 text-sm text-on-surface outline-none transition placeholder:text-outline focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
    />
  );
}

function TextArea({
  value,
  onChange,
  placeholder,
  maxLength,
}) {
  return (
    <textarea
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={4}
      maxLength={maxLength}
      className="w-full resize-y rounded-xl border border-outline/20 bg-surface-container-low px-4 py-3 text-sm leading-7 text-on-surface outline-none transition placeholder:text-outline focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
    />
  );
}

function BackendNotice({ children }) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-primary/10 bg-primary-fixed/40 p-3 text-sm leading-6 text-on-primary-fixed-variant"
    >
      <Icon className="mt-0.5 shrink-0 text-xl">
        info
      </Icon>

      <p>{children}</p>
    </div>
  );
}

function GroupsTab({ onCreateGroup }) {
  const groups = EMPTY_GROUPS;

  return (
    <div className="space-y-6">
      <div>
        <SectionHeading
          title="حلقه‌ها و تیم‌های فعال شما"
          description="گروه‌هایی که در آن‌ها عضو هستید در این قسمت نمایش داده می‌شوند."
          action={
            <PrimaryButton onClick={onCreateGroup}>
              <Icon className="text-lg">add</Icon>
              ایجاد گروه
            </PrimaryButton>
          }
        />

        <div className="mt-5">
          {groups.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {groups.map((group) => (
                <div
                  key={group.id}
                  className="rounded-2xl bg-white p-5 shadow-sm"
                >
                  <h3 className="font-bold text-on-surface">
                    {group.name}
                  </h3>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="groups"
              title="هنوز عضو گروهی نیستید"
              description="بعد از اتصال سرویس گروه‌ها، گروه‌های عضو شده و وضعیت فعالیت آن‌ها در این قسمت نمایش داده می‌شوند."
              actionLabel="ایجاد گروه جدید"
              onAction={onCreateGroup}
            />
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Icon className="text-2xl text-primary">
              diversity_3
            </Icon>

            <h3 className="font-bold text-on-surface">
              همراهی گروهی
            </h3>
          </div>

          <p className="mt-3 text-sm leading-7 text-on-surface-variant">
            گروه‌ها فضایی برای دنبال کردن اهداف مشترک، مشارکت در چالش‌ها و
            تشویق اعضا فراهم می‌کنند.
          </p>

          <div className="mt-4 rounded-xl bg-surface-container-low p-3">
            <ServiceStatus />
            <p className="mt-2 text-xs leading-6 text-on-surface-variant">
              اطلاعات اعضا، پیشرفت گروه و فعالیت‌های جمعی بعد از اتصال API
              دریافت خواهد شد.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Icon className="text-2xl text-secondary">
              favorite
            </Icon>

            <h3 className="font-bold text-on-surface">
              منشور جامعه LEVEL UP
            </h3>
          </div>

          <p className="mt-3 text-sm leading-7 text-on-surface-variant">
            هدف این فضا همراهی و رشد پایدار است. احترام به اعضا، حفظ حریم
            خصوصی و پرهیز از رقابت ناسالم، پایه تعاملات گروهی خواهد بود.
          </p>

          <div className="mt-4 flex items-center gap-2 rounded-xl bg-secondary-container/40 p-3 text-sm text-on-secondary-container">
            <Icon className="text-lg">verified_user</Icon>
            <span>رشد جمعی، بدون فشار و مقایسه ناسالم</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function FriendsTab({ onAddFriend }) {
  const friends = EMPTY_FRIENDS;

  const [search, setSearch] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);

  const normalizedSearch = search.trim().toLocaleLowerCase("fa");

  const filteredFriends = friends.filter((friend) => {
    const name = (friend.display_name || "").toLocaleLowerCase("fa");
    const username = (friend.username || "").toLocaleLowerCase("fa");

    const matchesSearch =
      !normalizedSearch ||
      name.includes(normalizedSearch) ||
      username.includes(normalizedSearch);

    const matchesOnline = !onlineOnly || friend.is_online === true;

    return matchesSearch && matchesOnline;
  });

  return (
    <div className="space-y-5">
      <SectionHeading
        title="همراهان و دوستان شما"
        description="دوستان خود را پیدا کنید و مسیر پیشرفت را در کنار هم ادامه دهید."
        action={
          <PrimaryButton onClick={onAddFriend}>
            <Icon className="text-lg">person_add</Icon>
            افزودن دوست
          </PrimaryButton>
        }
      />

      <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Icon className="absolute right-3 top-1/2 -translate-y-1/2 text-xl text-outline">
            search
          </Icon>

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="جست‌وجو با نام یا نام کاربری"
            className="w-full rounded-xl bg-surface-container-low py-3 pr-11 pl-4 text-sm outline-none transition focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <label className="flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-2 py-2 text-sm text-on-surface-variant">
          <input
            type="checkbox"
            checked={onlineOnly}
            onChange={(event) => setOnlineOnly(event.target.checked)}
            className="h-4 w-4 accent-primary"
          />

          فقط افراد آنلاین
        </label>
      </div>

      {filteredFriends.length > 0 ? (
        <div className="space-y-3">
          {filteredFriends.map((friend) => (
            <div
              key={friend.id}
              className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-primary-fixed font-bold text-primary">
                  {friend.initials || "?"}

                  {friend.is_online && (
                    <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-white bg-secondary" />
                  )}
                </div>

                <div>
                  <h3 className="font-bold text-on-surface">
                    {friend.display_name}
                  </h3>

                  <p className="mt-1 text-xs text-on-surface-variant">
                    {friend.username ? `@${friend.username}` : ""}
                  </p>
                </div>
              </div>

              <span className="text-xs text-on-surface-variant">
                {friend.is_online ? "آنلاین" : "آفلاین"}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon="person_search"
          title={
            search
              ? "نتیجه‌ای برای جست‌وجو وجود ندارد"
              : "هنوز دوستی ثبت نشده است"
          }
          description={
            search
              ? "برای جست‌وجوی واقعی کاربران، سرویس جست‌وجوی دوستان باید به بک‌اند متصل شود."
              : "پس از اتصال سرویس دوستان، فهرست همراهان شما در این قسمت نمایش داده می‌شود."
          }
          actionLabel="افزودن دوست"
          onAction={onAddFriend}
        />
      )}

      <BackendNotice>
        جست‌وجو در این صفحه فعلاً روی داده واقعی انجام نمی‌شود؛ API جست‌وجوی
        کاربران هنوز در پروژه وجود ندارد.
      </BackendNotice>
    </div>
  );
}

function RequestsTab() {
  const requests = EMPTY_REQUESTS;
  const invitations = EMPTY_INVITATIONS;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <Icon className="text-2xl text-primary">inbox</Icon>

          <div>
            <h2 className="font-bold text-on-surface">
              درخواست‌های دوستی
            </h2>

            <p className="mt-1 text-xs text-on-surface-variant">
              درخواست‌های دریافتی از کاربران
            </p>
          </div>
        </div>

        {requests.length > 0 ? (
          <div className="space-y-3">
            {requests.map((request) => (
              <div
                key={request.id}
                className="rounded-xl bg-surface-container-low p-3"
              >
                <p className="font-semibold">{request.display_name}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="mark_email_read"
            title="درخواست جدیدی وجود ندارد"
            description="درخواست‌های دوستی پس از اتصال سرویس مربوطه در این قسمت نمایش داده می‌شوند."
          />
        )}
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <Icon className="text-2xl text-tertiary">mail</Icon>

          <div>
            <h2 className="font-bold text-on-surface">
              دعوت‌نامه‌های گروه
            </h2>

            <p className="mt-1 text-xs text-on-surface-variant">
              دعوت به پیوستن به گروه‌های مختلف
            </p>
          </div>
        </div>

        {invitations.length > 0 ? (
          <div className="space-y-3">
            {invitations.map((invitation) => (
              <div
                key={invitation.id}
                className="rounded-xl bg-surface-container-low p-3"
              >
                <p className="font-semibold">{invitation.group_name}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="drafts"
            title="دعوت‌نامه‌ای دریافت نشده است"
            description="دعوت‌های گروهی بعد از پیاده‌سازی سرویس دعوت و عضویت در گروه نمایش داده خواهند شد."
          />
        )}
      </section>

      <div className="lg:col-span-2">
        <BackendNotice>
          پذیرش یا رد درخواست‌ها و دعوت‌نامه‌ها تا زمان پیاده‌سازی API مربوطه
          فعال نیست.
        </BackendNotice>
      </div>
    </div>
  );
}

function ExploreTab() {
  const groups = EMPTY_GROUPS;
  const suggestions = EMPTY_SUGGESTIONS;

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  return (
    <div className="space-y-5">
      <SectionHeading
        title="کاوش گروه‌های عمومی"
        description="گروه‌هایی را پیدا کنید که با علاقه‌ها و اهداف شما هم‌مسیر هستند."
      />

      <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm md:grid-cols-[1fr_220px]">
        <div className="relative">
          <Icon className="absolute right-3 top-1/2 -translate-y-1/2 text-xl text-outline">
            search
          </Icon>

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="نام گروه یا موضوع موردنظر..."
            className="w-full rounded-xl bg-surface-container-low py-3 pr-11 pl-4 text-sm outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="rounded-xl bg-surface-container-low px-4 py-3 text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary/20"
        >
          <option value="all">همه دسته‌ها</option>
          <option value="study">مطالعه و یادگیری</option>
          <option value="fitness">ورزش و سلامت</option>
          <option value="personal">رشد فردی</option>
          <option value="technology">فناوری و برنامه‌نویسی</option>
          <option value="other">سایر</option>
        </select>
      </div>

      {groups.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => (
            <div
              key={group.id}
              className="rounded-2xl bg-white p-5 shadow-sm"
            >
              <h3 className="font-bold">{group.name}</h3>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon="travel_explore"
          title="گروه عمومی برای نمایش وجود ندارد"
          description="فهرست گروه‌های عمومی پس از اتصال سرویس کاوش گروه‌ها و دریافت اطلاعات از سرور نمایش داده می‌شود."
        />
      )}

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Icon className="text-2xl text-tertiary">auto_awesome</Icon>

          <div>
            <h3 className="font-bold text-on-surface">
              پیشنهاد گروه‌های متناسب
            </h3>

            <p className="mt-1 text-xs text-on-surface-variant">
              بر اساس علاقه‌ها و هدف‌های شما
            </p>
          </div>
        </div>

        {suggestions.length > 0 ? (
          <div className="mt-4 space-y-3">
            {suggestions.map((item) => (
              <div key={item.id}>
                {item.name}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-surface-container-low p-4 text-sm leading-7 text-on-surface-variant">
            پیشنهاد هوشمند گروه‌ها در حال حاضر در دسترس نیست. برای نمایش
            پیشنهادهای واقعی، ابتدا باید سرویس پیشنهاد گروه پیاده‌سازی شود.
          </p>
        )}
      </div>

      <BackendNotice>
        فیلترها و ورودی‌های این قسمت آماده‌اند، اما جست‌وجو و دریافت گروه‌ها
        تا زمان اتصال API نتیجه واقعی برنمی‌گردانند.
      </BackendNotice>
    </div>
  );
}

function FriendsAndGroupsPage() {
  const [activeTab, setActiveTab] = useState("groups");

  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [addFriendOpen, setAddFriendOpen] = useState(false);

  const [groupName, setGroupName] = useState("");
  const [groupDescription, setGroupDescription] = useState("");
  const [groupCategory, setGroupCategory] = useState("study");
  const [groupVisibility, setGroupVisibility] = useState("public");

  const [friendIdentifier, setFriendIdentifier] = useState("");

  const [modalNotice, setModalNotice] = useState("");

  const closeCreateGroup = () => {
    setCreateGroupOpen(false);
    setModalNotice("");
  };

  const closeAddFriend = () => {
    setAddFriendOpen(false);
    setModalNotice("");
  };

  const openCreateGroup = () => {
    setModalNotice("");
    setCreateGroupOpen(true);
  };

  const openAddFriend = () => {
    setModalNotice("");
    setAddFriendOpen(true);
  };

  const handleCreateGroup = (event) => {
    event.preventDefault();

    setModalNotice(
      "اطلاعات فرم دریافت شد، اما گروهی ایجاد نشد. ثبت گروه پس از پیاده‌سازی و اتصال API فعال می‌شود."
    );
  };

  const handleAddFriend = (event) => {
    event.preventDefault();

    setModalNotice(
      "درخواستی ارسال نشد. جست‌وجوی کاربران و ارسال درخواست دوستی پس از اتصال API فعال خواهد شد."
    );
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case "friends":
        return <FriendsTab onAddFriend={openAddFriend} />;

      case "requests":
        return <RequestsTab />;

      case "explore":
        return <ExploreTab />;

      case "groups":
      default:
        return <GroupsTab onCreateGroup={openCreateGroup} />;
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-primary via-primary-container to-tertiary p-5 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-28 right-1/3 h-72 w-72 rounded-full bg-secondary-fixed/20 blur-3xl" />

        <div className="relative z-10">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white">
              <Icon className="text-base">group_work</Icon>
              فضای همراهی و رشد پایدار
            </span>

            <ServiceStatus />
          </div>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                دوستان و گروه‌های همراه
              </h1>

              <p className="mt-3 text-sm leading-8 text-white/85 sm:text-base">
                مسیر رشد با همراهی افراد هم‌هدف لذت‌بخش‌تر می‌شود. دوستان
                خود را پیدا کنید، به گروه‌ها بپیوندید و در کنار دیگران
                پیشرفت کنید.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openCreateGroup}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-primary shadow-md transition hover:bg-primary-fixed"
              >
                <Icon className="text-xl">add_circle</Icon>
                ایجاد گروه جدید
              </button>

              <button
                type="button"
                onClick={openAddFriend}
                className="inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-3 text-sm font-bold text-white shadow-md transition hover:brightness-95"
              >
                <Icon className="text-xl">person_add</Icon>
                افزودن دوست
              </button>
            </div>
          </div>

          {/* Metrics */}
          <div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/15 pt-5 sm:grid-cols-4">
            <MetricCard
              icon="diversity_3"
              label="گروه‌های عضو"
            />

            <MetricCard
              icon="how_to_reg"
              label="تعداد دوستان"
            />

            <MetricCard
              icon="waving_hand"
              label="قدش‌های ارسال‌شده"
            />

            <MetricCard
              icon="workspace_premium"
              label="فعالیت جمعی"
            />
          </div>
        </div>
      </section>

      {/* Tabs */}
      <nav
        aria-label="بخش‌های دوستان و گروه‌ها"
        className="flex gap-2 overflow-x-auto rounded-2xl bg-white p-2 shadow-sm"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                active
                  ? "bg-primary text-white shadow-sm"
                  : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
              }`}
            >
              <Icon className="text-xl">
                {tab.icon}
              </Icon>

              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Tab content */}
      <div className="min-h-[350px]">
        {renderActiveTab()}
      </div>

      {/* Create group modal */}
      <Modal
        open={createGroupOpen}
        onClose={closeCreateGroup}
        title="ایجاد گروه جدید"
        description="مشخصات اولیه گروه را وارد کنید."
      >
        <form onSubmit={handleCreateGroup} className="space-y-5">
          <FormField label="نام گروه">
            <TextInput
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="مثلاً گروه مطالعه روزانه"
              required
              maxLength={100}
            />
          </FormField>

          <FormField
            label="توضیحات"
            hint="هدف گروه و نوع فعالیت اعضا را توضیح دهید."
          >
            <TextArea
              value={groupDescription}
              onChange={(event) => setGroupDescription(event.target.value)}
              placeholder="درباره گروه بنویسید..."
              maxLength={1000}
            />
          </FormField>

          <FormField label="دسته‌بندی گروه">
            <select
              value={groupCategory}
              onChange={(event) => setGroupCategory(event.target.value)}
              className="w-full rounded-xl border border-outline/20 bg-surface-container-low px-4 py-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
            >
              <option value="study">مطالعه و یادگیری</option>
              <option value="fitness">ورزش و سلامت</option>
              <option value="personal">رشد فردی</option>
              <option value="technology">فناوری و برنامه‌نویسی</option>
              <option value="other">سایر</option>
            </select>
          </FormField>

          <FormField label="سطح دسترسی">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-outline/20 bg-surface-container-low p-3 text-sm">
                <input
                  type="radio"
                  name="groupVisibility"
                  value="public"
                  checked={groupVisibility === "public"}
                  onChange={(event) => setGroupVisibility(event.target.value)}
                  className="accent-primary"
                />

                عمومی
              </label>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-outline/20 bg-surface-container-low p-3 text-sm">
                <input
                  type="radio"
                  name="groupVisibility"
                  value="private"
                  checked={groupVisibility === "private"}
                  onChange={(event) => setGroupVisibility(event.target.value)}
                  className="accent-primary"
                />

                خصوصی
              </label>
            </div>
          </FormField>

          <BackendNotice>
            این فرم در حال حاضر پیش‌نمایش رابط کاربری است. با ثبت آن گروهی
            ساخته نمی‌شود؛ قابلیت ایجاد گروه به API نیاز دارد.
          </BackendNotice>

          {modalNotice && (
            <p
              role="status"
              className="rounded-xl bg-surface-container-low p-3 text-sm leading-6 text-on-surface-variant"
            >
              {modalNotice}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <SecondaryButton onClick={closeCreateGroup}>
              بستن
            </SecondaryButton>

            <PrimaryButton type="submit">
              <Icon className="text-lg">add</Icon>
              بررسی فرم
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Add friend modal */}
      <Modal
        open={addFriendOpen}
        onClose={closeAddFriend}
        title="افزودن دوست"
        description="برای پیدا کردن کاربر، نام کاربری یا ایمیل او را وارد کنید."
      >
        <form onSubmit={handleAddFriend} className="space-y-5">
          <FormField
            label="نام کاربری یا ایمیل"
            hint="حداقل ۳ کاراکتر وارد کنید."
          >
            <TextInput
              value={friendIdentifier}
              onChange={(event) => setFriendIdentifier(event.target.value)}
              placeholder="username یا name@example.com"
              required
              maxLength={254}
            />
          </FormField>

          <BackendNotice>
            جست‌وجو و ارسال درخواست دوستی به سرویس سمت سرور نیاز دارد و هنوز
            فعال نشده است.
          </BackendNotice>

          {modalNotice && (
            <p
              role="status"
              className="rounded-xl bg-surface-container-low p-3 text-sm leading-6 text-on-surface-variant"
            >
              {modalNotice}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <SecondaryButton onClick={closeAddFriend}>
              بستن
            </SecondaryButton>

            <PrimaryButton
              type="submit"
              disabled={friendIdentifier.trim().length < 3}
            >
              <Icon className="text-lg">search</Icon>
              بررسی کاربر
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default FriendsAndGroupsPage;