import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import communityService from "../../services/communityService";
import useDebounce from "../../features/auth/hooks/useDebounce";

const TABS = [
  { id: "groups", label: "گروه‌های من", icon: "groups" },
  { id: "friends", label: "لیست دوستان", icon: "group" },
  { id: "requests", label: "درخواست‌ها و دعوت‌ها", icon: "mark_email_unread" },
  { id: "explore", label: "کاوش گروه‌های عمومی", icon: "explore" },
];

const QUERY_KEYS = {
  overview: ["community", "overview"],
  groups: ["community", "groups"],
  friends: ["community", "friends"],
  requests: ["community", "friend-requests"],
  invitations: ["community", "group-invitations"],
  explore: ["community", "explore-groups"],
  userSearch: ["community", "user-search"],
};

function getErrorMessage(error, fallback = "عملیات انجام نشد. دوباره تلاش کنید.") {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.detail ||
    error?.message ||
    fallback
  );
}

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
      <h3 className="text-base font-bold text-on-surface">{title}</h3>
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
          <h2 className="text-lg font-bold text-on-surface">{title}</h2>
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

function MetricCard({ icon, label, value }) {
  return (
    <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
      <div className="flex items-center gap-2 text-white/85">
        <Icon className="text-xl">{icon}</Icon>
        <span className="text-xs">{label}</span>
      </div>
      <p className="mt-2 text-xl font-extrabold text-white">
        {value ?? "—"}
      </p>
    </div>
  );
}

function Modal({ open, onClose, title, description, children }) {
  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="community-modal-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="community-modal-title" className="text-lg font-bold text-on-surface">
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
            className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container"
            aria-label="بستن"
          >
            <Icon>close</Icon>
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </section>
    </div>
  );
}

function FormField({ label, hint, children }) {
  return (
    <label className="block space-y-2">
      <span className="block text-sm font-semibold text-on-surface">{label}</span>
      {children}
      {hint && <span className="block text-xs leading-5 text-on-surface-variant">{hint}</span>}
    </label>
  );
}

function TextInput(props) {
  return (
    <input
      {...props}
      className={`w-full rounded-xl border border-outline/20 bg-surface-container-low px-4 py-3 text-sm text-on-surface outline-none transition placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/10 ${props.className || ""}`}
    />
  );
}

function TextArea(props) {
  return (
    <textarea
      {...props}
      rows={3}
      className={`w-full resize-y rounded-xl border border-outline/20 bg-surface-container-low px-4 py-3 text-sm text-on-surface outline-none transition placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/10 ${props.className || ""}`}
    />
  );
}

function QueryState({ isLoading, isError, error, onRetry, children, empty }) {
  if (isLoading) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-sm text-on-surface-variant shadow-sm">
        <Icon className="mb-2 animate-spin text-2xl">progress_activity</Icon>
        <p>در حال دریافت اطلاعات...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-error/20 bg-error-container/40 p-5 text-sm leading-7 text-on-error-container">
        <p>{getErrorMessage(error, "دریافت اطلاعات از سرور ناموفق بود.")}</p>
        {onRetry && (
          <SecondaryButton onClick={onRetry} className="mt-3">
            تلاش دوباره
          </SecondaryButton>
        )}
      </div>
    );
  }

  return children ?? empty;
}

function PersonAvatar({ person, online = false }) {
  const initials = person?.initials || (person?.display_name || person?.username || "?").slice(0, 1);

  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary-fixed font-bold text-primary">
      <span>{initials}</span>
      {person?.avatar_url && (
        <img
          src={person.avatar_url}
          alt={person.display_name || person.username || ""}
          className="absolute inset-0 h-full w-full object-cover"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
      {online && (
        <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-secondary" />
      )}
    </div>
  );
}

function FriendsAndGroupsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("groups");

  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [addFriendOpen, setAddFriendOpen] = useState(false);

  const [groupName, setGroupName] = useState("");
  const [groupDescription, setGroupDescription] = useState("");
  const [groupCategory, setGroupCategory] = useState("study");
  const [groupVisibility, setGroupVisibility] = useState("public");
  const [friendIdentifier, setFriendIdentifier] = useState("");

  const [friendsSearch, setFriendsSearch] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [exploreSearch, setExploreSearch] = useState("");
  const [exploreCategory, setExploreCategory] = useState("all");

  const debouncedFriendsSearch = useDebounce(friendsSearch.trim(), 350);
  const debouncedExploreSearch = useDebounce(exploreSearch.trim(), 350);
  const debouncedFriendIdentifier = useDebounce(friendIdentifier.trim(), 350);

  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const overviewQuery = useQuery({
    queryKey: QUERY_KEYS.overview,
    queryFn: communityService.getOverview,
    staleTime: 30_000,
  });

  const groupsQuery = useQuery({
    queryKey: QUERY_KEYS.groups,
    queryFn: () => communityService.getMyGroups({ page: 1, page_size: 30 }),
    enabled: activeTab === "groups",
    staleTime: 30_000,
  });

  const friendsQuery = useQuery({
    queryKey: [...QUERY_KEYS.friends, debouncedFriendsSearch, onlineOnly],
    queryFn: () => communityService.getFriends({
      search: debouncedFriendsSearch || undefined,
      online_only: onlineOnly,
      page: 1,
      page_size: 50,
    }),
    enabled: activeTab === "friends",
    staleTime: 15_000,
  });

  const requestsQuery = useQuery({
    queryKey: QUERY_KEYS.requests,
    queryFn: communityService.getFriendRequests,
    enabled: activeTab === "requests",
    staleTime: 15_000,
  });

  const invitationsQuery = useQuery({
    queryKey: QUERY_KEYS.invitations,
    queryFn: () => communityService.getGroupInvitations({ page: 1, page_size: 30 }),
    enabled: activeTab === "requests",
    staleTime: 15_000,
  });

  const exploreQuery = useQuery({
    queryKey: [...QUERY_KEYS.explore, debouncedExploreSearch, exploreCategory],
    queryFn: () => communityService.exploreGroups({
      search: debouncedExploreSearch || undefined,
      category: exploreCategory,
      page: 1,
      page_size: 30,
    }),
    enabled: activeTab === "explore",
    staleTime: 30_000,
  });

  const userSearchQuery = useQuery({
    queryKey: [...QUERY_KEYS.userSearch, debouncedFriendIdentifier],
    queryFn: () => communityService.searchUsers(debouncedFriendIdentifier, { page: 1, page_size: 10 }),
    enabled: addFriendOpen && debouncedFriendIdentifier.length >= 3,
    staleTime: 15_000,
  });

  const refreshCommunity = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["community"] }),
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
    ]);
  };

  const createGroupMutation = useMutation({
    mutationFn: communityService.createGroup,
    onSuccess: async () => {
      await refreshCommunity();
      setGroupName("");
      setGroupDescription("");
      setGroupCategory("study");
      setGroupVisibility("public");
      setCreateGroupOpen(false);
      setActionError("");
      setActionMessage("گروه با موفقیت ایجاد شد.");
      setActiveTab("groups");
    },
    onError: (error) => {
      setActionError(getErrorMessage(error, "ایجاد گروه انجام نشد."));
      setActionMessage("");
    },
  });

  const sendFriendRequestMutation = useMutation({
    mutationFn: communityService.sendFriendRequest,
    onSuccess: async (data) => {
      await refreshCommunity();
      setActionError("");
      setActionMessage(data?.message || "درخواست دوستی ارسال شد.");
      setFriendIdentifier("");
      setAddFriendOpen(false);
    },
    onError: (error) => {
      setActionError(getErrorMessage(error, "ارسال درخواست دوستی انجام نشد."));
      setActionMessage("");
    },
  });

  const friendRequestActionMutation = useMutation({
    mutationFn: ({ requestId, action }) => communityService.respondFriendRequest(requestId, action),
    onSuccess: async (data) => {
      await refreshCommunity();
      setActionError("");
      setActionMessage(data?.message || "وضعیت درخواست دوستی تغییر کرد.");
    },
    onError: (error) => {
      setActionError(getErrorMessage(error, "تغییر وضعیت درخواست انجام نشد."));
      setActionMessage("");
    },
  });

  const groupJoinMutation = useMutation({
    mutationFn: communityService.joinGroup,
    onSuccess: async (data) => {
      await refreshCommunity();
      setActionError("");
      setActionMessage(data?.message || "درخواست عضویت ثبت شد.");
    },
    onError: (error) => {
      setActionError(getErrorMessage(error, "عضویت در گروه انجام نشد."));
      setActionMessage("");
    },
  });

  const groupLeaveMutation = useMutation({
    mutationFn: communityService.leaveGroup,
    onSuccess: async (data) => {
      await refreshCommunity();
      setActionError("");
      setActionMessage(data?.message || "از گروه خارج شدید.");
    },
    onError: (error) => {
      setActionError(getErrorMessage(error, "خروج از گروه انجام نشد."));
      setActionMessage("");
    },
  });

  const invitationActionMutation = useMutation({
    mutationFn: ({ membershipId, action }) => communityService.respondGroupInvitation(membershipId, action),
    onSuccess: async (data) => {
      await refreshCommunity();
      setActionError("");
      setActionMessage(data?.message || "وضعیت دعوت‌نامه تغییر کرد.");
    },
    onError: (error) => {
      setActionError(getErrorMessage(error, "تغییر وضعیت دعوت‌نامه انجام نشد."));
      setActionMessage("");
    },
  });

  const openCreateGroup = () => {
    createGroupMutation.reset();
    setActionError("");
    setCreateGroupOpen(true);
  };

  const closeCreateGroup = () => setCreateGroupOpen(false);

  const openAddFriend = () => {
    sendFriendRequestMutation.reset();
    setFriendIdentifier("");
    setActionError("");
    setAddFriendOpen(true);
  };

  const closeAddFriend = () => {
    setAddFriendOpen(false);
    setFriendIdentifier("");
    sendFriendRequestMutation.reset();
  };

  const handleCreateGroup = (event) => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");
    createGroupMutation.mutate({
      name: groupName.trim(),
      description: groupDescription.trim(),
      category: groupCategory,
      visibility: groupVisibility,
    });
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case "friends": {
        const friends = friendsQuery.data?.friends || [];
        return (
          <div className="space-y-5">
            <SectionHeading
              title="همراهان و دوستان شما"
              description="دوستان خود را پیدا کنید و مسیر پیشرفت را در کنار هم ادامه دهید."
              action={
                <PrimaryButton onClick={openAddFriend}>
                  <Icon className="text-lg">person_add</Icon>
                  افزودن دوست
                </PrimaryButton>
              }
            />

            <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Icon className="absolute right-3 top-1/2 -translate-y-1/2 text-xl text-outline">search</Icon>
                <input
                  type="search"
                  value={friendsSearch}
                  onChange={(event) => setFriendsSearch(event.target.value)}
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

            <QueryState
              isLoading={friendsQuery.isLoading}
              isError={friendsQuery.isError}
              error={friendsQuery.error}
              onRetry={() => friendsQuery.refetch()}
            >
              {friends.length > 0 ? (
                <div className="space-y-3">
                  {friends.map((friend) => (
                    <div key={friend.id} className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <PersonAvatar person={friend} online={friend.is_online} />
                        <div>
                          <h3 className="font-bold text-on-surface">{friend.display_name}</h3>
                          <p className="mt-1 text-xs text-on-surface-variant">{friend.username ? `@${friend.username}` : ""}</p>
                        </div>
                      </div>
                      <span className={`text-xs font-semibold ${friend.is_online ? "text-secondary" : "text-on-surface-variant"}`}>
                        {friend.is_online ? "آنلاین" : "آفلاین"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon="person_search"
                  title={friendsSearch || onlineOnly ? "نتیجه‌ای برای جست‌وجو وجود ندارد" : "هنوز دوستی ثبت نشده است"}
                  description={friendsSearch || onlineOnly ? "فیلترهای جست‌وجو را تغییر دهید." : "با جست‌وجوی نام کاربری دوستانتان را پیدا کنید."}
                  actionLabel="افزودن دوست"
                  onAction={() => setAddFriendOpen(true)}
                />
              )}
            </QueryState>
          </div>
        );
      }

      case "requests": {
        const incoming = requestsQuery.data?.incoming || [];
        const outgoing = requestsQuery.data?.outgoing || [];
        const invitations = invitationsQuery.data?.invitations || [];
        const isLoading = requestsQuery.isLoading || invitationsQuery.isLoading;
        const isError = requestsQuery.isError || invitationsQuery.isError;
        const error = requestsQuery.error || invitationsQuery.error;

        return (
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-center gap-2">
                <Icon className="text-2xl text-primary">inbox</Icon>
                <div>
                  <h2 className="font-bold text-on-surface">درخواست‌های دوستی</h2>
                  <p className="mt-1 text-xs text-on-surface-variant">درخواست‌های دریافتی و ارسالی</p>
                </div>
              </div>
              <QueryState isLoading={isLoading} isError={isError} error={error} onRetry={() => { requestsQuery.refetch(); invitationsQuery.refetch(); }}>
                {incoming.length || outgoing.length ? (
                  <div className="space-y-4">
                    {incoming.length > 0 && (
                      <div className="space-y-3">
                        <p className="text-xs font-bold text-on-surface-variant">دریافتی ({incoming.length})</p>
                        {incoming.map((request) => (
                          <div key={request.request_id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <PersonAvatar person={request} />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{request.display_name}</p>
                                <p className="text-xs text-on-surface-variant">@{request.username}</p>
                              </div>
                            </div>
                            <div className="flex shrink-0 gap-2">
                              <PrimaryButton
                                disabled={friendRequestActionMutation.isPending}
                                onClick={() => friendRequestActionMutation.mutate({ requestId: request.request_id, action: "accept" })}
                              >قبول</PrimaryButton>
                              <SecondaryButton
                                disabled={friendRequestActionMutation.isPending}
                                onClick={() => friendRequestActionMutation.mutate({ requestId: request.request_id, action: "reject" })}
                              >رد</SecondaryButton>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {outgoing.length > 0 && (
                      <div className="space-y-3">
                        <p className="text-xs font-bold text-on-surface-variant">ارسالی ({outgoing.length})</p>
                        {outgoing.map((request) => (
                          <div key={request.request_id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3">
                            <div className="flex items-center gap-3">
                              <PersonAvatar person={request} />
                              <div>
                                <p className="text-sm font-semibold">{request.display_name}</p>
                                <p className="text-xs text-on-surface-variant">در انتظار پاسخ</p>
                              </div>
                            </div>
                            <SecondaryButton
                              disabled={friendRequestActionMutation.isPending}
                              onClick={() => friendRequestActionMutation.mutate({ requestId: request.request_id, action: "cancel" })}
                            >لغو</SecondaryButton>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <EmptyState icon="mark_email_read" title="درخواست جدیدی وجود ندارد" description="درخواست‌های دوستی دریافتی یا ارسالی شما در این قسمت نمایش داده می‌شوند." />
                )}
              </QueryState>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-center gap-2">
                <Icon className="text-2xl text-tertiary">mail</Icon>
                <div>
                  <h2 className="font-bold text-on-surface">دعوت‌نامه‌های گروه</h2>
                  <p className="mt-1 text-xs text-on-surface-variant">دعوت به پیوستن به گروه‌های مختلف</p>
                </div>
              </div>
              <QueryState isLoading={isLoading} isError={isError} error={error} onRetry={() => invitationsQuery.refetch()}>
                {invitations.length > 0 ? (
                  <div className="space-y-3">
                    {invitations.map((invitation) => (
                      <div key={invitation.id} className="rounded-xl bg-surface-container-low p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold">{invitation.group_name}</p>
                            <p className="mt-1 text-xs text-on-surface-variant">
                              دعوت‌کننده: {invitation.inviter?.display_name || "یکی از اعضا"}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-2">
                            <PrimaryButton
                              disabled={invitationActionMutation.isPending}
                              onClick={() => invitationActionMutation.mutate({ membershipId: invitation.id, action: "accept" })}
                            >پذیرش</PrimaryButton>
                            <SecondaryButton
                              disabled={invitationActionMutation.isPending}
                              onClick={() => invitationActionMutation.mutate({ membershipId: invitation.id, action: "reject" })}
                            >رد</SecondaryButton>
                          </div>
                        </div>
                        {invitation.group?.description && (
                          <p className="mt-2 text-xs leading-6 text-on-surface-variant">{invitation.group.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon="drafts" title="دعوت‌نامه‌ای دریافت نشده است" description="دعوت‌نامه‌های جدید گروه‌ها در این بخش نمایش داده می‌شوند." />
                )}
              </QueryState>
            </section>
          </div>
        );
      }

      case "explore": {
        const groups = exploreQuery.data?.groups || [];
        return (
          <div className="space-y-5">
            <SectionHeading
              title="کاوش گروه‌های عمومی"
              description="گروه‌هایی را پیدا کنید که با علاقه‌ها و اهداف شما هم‌مسیر هستند."
            />

            <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm md:grid-cols-[1fr_220px]">
              <div className="relative">
                <Icon className="absolute right-3 top-1/2 -translate-y-1/2 text-xl text-outline">search</Icon>
                <input
                  type="search"
                  value={exploreSearch}
                  onChange={(event) => setExploreSearch(event.target.value)}
                  placeholder="نام گروه یا موضوع موردنظر..."
                  className="w-full rounded-xl bg-surface-container-low py-3 pr-11 pl-4 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <select
                value={exploreCategory}
                onChange={(event) => setExploreCategory(event.target.value)}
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

            <QueryState isLoading={exploreQuery.isLoading} isError={exploreQuery.isError} error={exploreQuery.error} onRetry={() => exploreQuery.refetch()}>
              {groups.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {groups.map((group) => {
                    const joined = group.membership_status === "active";
                    const requested = group.membership_status === "requested";
                    return (
                      <article key={group.id} className="flex flex-col rounded-2xl bg-white p-5 shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-bold text-on-surface">{group.name}</h3>
                            <p className="mt-1 text-xs text-on-surface-variant">{group.category} · {group.visibility === "public" ? "عمومی" : "خصوصی"}</p>
                          </div>
                          <span className="rounded-full bg-primary-fixed px-2 py-1 text-xs font-semibold text-primary">
                            {group.member_count} عضو
                          </span>
                        </div>
                        {group.description && <p className="mt-3 flex-1 text-sm leading-7 text-on-surface-variant">{group.description}</p>}
                        <p className="mt-3 text-xs text-on-surface-variant">سازنده: {group.creator?.display_name || "کاربر LEVEL UP"}</p>
                        <div className="mt-4">
                          {joined ? (
                            <div className="flex flex-wrap gap-2">
                              <span className="inline-flex rounded-xl bg-secondary-container/40 px-3 py-2 text-xs font-bold text-secondary">عضو گروه هستید</span>
                              <PrimaryButton onClick={() => navigate(`/groups/${group.id}/chat`, { state: { group } })} className="flex-1">
                                <Icon className="text-lg">forum</Icon>
                                تالار گفت‌وگو
                              </PrimaryButton>
                            </div>
                          ) : requested ? (
                            <span className="inline-flex rounded-xl bg-surface-container px-3 py-2 text-xs font-bold text-on-surface-variant">درخواست عضویت ارسال شده</span>
                          ) : (
                            <PrimaryButton
                              disabled={group.is_full || groupJoinMutation.isPending}
                              onClick={() => groupJoinMutation.mutate(group.id)}
                              className="w-full"
                            >
                              {group.is_full ? "ظرفیت تکمیل است" : "عضویت در گروه"}
                            </PrimaryButton>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState icon="travel_explore" title="گروه عمومی برای نمایش وجود ندارد" description="با تغییر عبارت جست‌وجو یا دسته‌بندی، گروه‌های دیگری را بررسی کنید." />
              )}
            </QueryState>

            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <Icon className="text-2xl text-tertiary">auto_awesome</Icon>
                <div>
                  <h3 className="font-bold text-on-surface">پیشنهاد گروه‌های متناسب</h3>
                  <p className="mt-1 text-xs text-on-surface-variant">بر اساس علاقه‌ها و هدف‌های شما</p>
                </div>
              </div>
              <p className="mt-4 rounded-xl bg-surface-container-low p-4 text-sm leading-7 text-on-surface-variant">
                پیشنهاد هوشمند گروه‌ها هنوز در بک‌اند پیاده‌سازی نشده است. در حال حاضر می‌توانید از جست‌وجو و فیلتر دسته‌بندی استفاده کنید.
              </p>
            </div>
          </div>
        );
      }

      case "groups":
      default: {
        const groups = groupsQuery.data?.groups || [];
        return (
          <div className="space-y-6">
            <SectionHeading
              title="حلقه‌ها و تیم‌های فعال شما"
              description="گروه‌هایی که در آن‌ها عضو هستید در این قسمت نمایش داده می‌شوند."
              action={
                <PrimaryButton onClick={openCreateGroup}>
                  <Icon className="text-lg">add</Icon>
                  ایجاد گروه
                </PrimaryButton>
              }
            />
            <QueryState isLoading={groupsQuery.isLoading} isError={groupsQuery.isError} error={groupsQuery.error} onRetry={() => groupsQuery.refetch()}>
              {groups.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {groups.map((group) => (
                    <article key={group.id} className="rounded-2xl bg-white p-5 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-bold text-on-surface">{group.name}</h3>
                        <span className="rounded-full bg-primary-fixed px-2 py-1 text-xs font-semibold text-primary">
                          {group.my_role === "owner" ? "مالک" : group.my_role === "admin" ? "مدیر" : "عضو"}
                        </span>
                      </div>
                      {group.description && <p className="mt-3 text-sm leading-7 text-on-surface-variant">{group.description}</p>}
                      <div className="mt-4 flex items-center justify-between text-xs text-on-surface-variant">
                        <span>{group.member_count} عضو</span>
                        <span>{group.visibility === "public" ? "عمومی" : "خصوصی"}</span>
                      </div>
                      <PrimaryButton className="mt-4 w-full" onClick={() => navigate(`/groups/${group.id}/chat`, { state: { group } })}>
                        <Icon className="text-lg">forum</Icon>
                        تالار گفت‌وگو
                      </PrimaryButton>
                      {group.my_role === "member" && (
                        <SecondaryButton
                          className="mt-4 w-full"
                          disabled={groupLeaveMutation.isPending}
                          onClick={() => {
                            const confirmed = window.confirm(`از گروه «${group.name}» خارج می‌شوید؟`);
                            if (confirmed) groupLeaveMutation.mutate(group.id);
                          }}
                        >خروج از گروه</SecondaryButton>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon="groups"
                  title="هنوز عضو گروهی نیستید"
                  description="می‌توانید گروه جدید بسازید یا از بخش کاوش، به یک گروه عمومی بپیوندید."
                  actionLabel="کاوش گروه‌ها"
                  onAction={() => setActiveTab("explore")}
                />
              )}
            </QueryState>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-2xl bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Icon className="text-2xl text-primary">diversity_3</Icon>
                  <h3 className="font-bold text-on-surface">همراهی گروهی</h3>
                </div>
                <p className="mt-3 text-sm leading-7 text-on-surface-variant">
                  گروه‌ها فضایی برای دنبال کردن اهداف مشترک، مشارکت در چالش‌ها و تشویق اعضا فراهم می‌کنند.
                </p>
              </div>
              <div className="rounded-2xl bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Icon className="text-2xl text-secondary">favorite</Icon>
                  <h3 className="font-bold text-on-surface">منشور جامعه LEVEL UP</h3>
                </div>
                <p className="mt-3 text-sm leading-7 text-on-surface-variant">
                  هدف این فضا همراهی و رشد پایدار است. احترام به اعضا، حفظ حریم خصوصی و پرهیز از رقابت ناسالم، پایه تعاملات گروهی خواهد بود.
                </p>
              </div>
            </div>
          </div>
        );
      }
    }
  };

  const overview = overviewQuery.data || {};

  return (
    <div className="space-y-6" dir="rtl">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-primary via-primary-container to-tertiary p-5 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-1/3 h-72 w-72 rounded-full bg-secondary-fixed/20 blur-3xl" />
        <div className="relative z-10">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white">
              <Icon className="text-base">group_work</Icon>
              فضای همراهی و رشد پایدار
            </span>
            <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white">
              <Icon className="ml-1 align-middle text-sm">cloud_done</Icon>
              متصل به سرور
            </span>
          </div>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">دوستان و گروه‌های همراه</h1>
              <p className="mt-3 text-sm leading-8 text-white/85 sm:text-base">
                مسیر رشد با همراهی افراد هم‌هدف لذت‌بخش‌تر می‌شود. دوستان خود را پیدا کنید، به گروه‌ها بپیوندید و در کنار دیگران پیشرفت کنید.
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

          <div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/15 pt-5 sm:grid-cols-4">
            <MetricCard icon="diversity_3" label="گروه‌های عضو" value={overview.groups_count} />
            <MetricCard icon="how_to_reg" label="تعداد دوستان" value={overview.friends_count} />
            <MetricCard icon="waving_hand" label="درخواست‌های ورودی" value={overview.incoming_friend_requests} />
            <MetricCard icon="mail" label="دعوت‌نامه‌های گروه" value={overview.pending_group_invitations} />
          </div>
          {overviewQuery.isError && (
            <p className="mt-3 text-xs text-white/90">آمار ارتباطات در حال حاضر دریافت نشد؛ سایر بخش‌ها جداگانه بارگذاری می‌شوند.</p>
          )}
        </div>
      </section>

      {(actionMessage || actionError) && (
        <div
          role="status"
          className={`rounded-xl p-3 text-sm leading-6 ${actionError ? "border border-error/20 bg-error-container/40 text-on-error-container" : "border border-secondary/20 bg-secondary-container/30 text-on-secondary-container"}`}
        >
          <div className="flex items-center justify-between gap-3">
            <span>{actionError || actionMessage}</span>
            <button type="button" onClick={() => { setActionError(""); setActionMessage(""); }} aria-label="بستن پیام">
              <Icon>close</Icon>
            </button>
          </div>
        </div>
      )}

      <nav aria-label="بخش‌های دوستان و گروه‌ها" className="flex gap-2 overflow-x-auto rounded-2xl bg-white p-2 shadow-sm">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${active ? "bg-primary text-white shadow-sm" : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"}`}
            >
              <Icon className="text-xl">{tab.icon}</Icon>
              {tab.label}
            </button>
          );
        })}
      </nav>

      <div className="min-h-[350px]">{renderActiveTab()}</div>

      <Modal
        open={createGroupOpen}
        onClose={closeCreateGroup}
        title="ایجاد گروه جدید"
        description="مشخصات اولیه گروه را وارد کنید."
      >
        <form onSubmit={handleCreateGroup} className="space-y-5">
          <FormField label="نام گروه">
            <TextInput value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="مثلاً گروه مطالعه روزانه" required maxLength={100} />
          </FormField>
          <FormField label="توضیحات" hint="هدف گروه و نوع فعالیت اعضا را توضیح دهید.">
            <TextArea value={groupDescription} onChange={(event) => setGroupDescription(event.target.value)} placeholder="درباره گروه بنویسید..." maxLength={1000} />
          </FormField>
          <FormField label="دسته‌بندی گروه">
            <select value={groupCategory} onChange={(event) => setGroupCategory(event.target.value)} className="w-full rounded-xl border border-outline/20 bg-surface-container-low px-4 py-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/10">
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
                <input type="radio" name="groupVisibility" value="public" checked={groupVisibility === "public"} onChange={(event) => setGroupVisibility(event.target.value)} className="accent-primary" />
                عمومی
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-outline/20 bg-surface-container-low p-3 text-sm">
                <input type="radio" name="groupVisibility" value="private" checked={groupVisibility === "private"} onChange={(event) => setGroupVisibility(event.target.value)} className="accent-primary" />
                خصوصی
              </label>
            </div>
          </FormField>
          {createGroupMutation.isError && <p className="rounded-xl bg-error-container/40 p-3 text-sm text-on-error-container">{getErrorMessage(createGroupMutation.error)}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <SecondaryButton onClick={closeCreateGroup}>بستن</SecondaryButton>
            <PrimaryButton type="submit" disabled={!groupName.trim() || createGroupMutation.isPending}>
              <Icon className="text-lg">{createGroupMutation.isPending ? "progress_activity" : "add"}</Icon>
              {createGroupMutation.isPending ? "در حال ایجاد..." : "ایجاد گروه"}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal
        open={addFriendOpen}
        onClose={closeAddFriend}
        title="افزودن دوست"
        description="برای پیدا کردن کاربر، نام کاربری یا ایمیل او را وارد کنید."
      >
        <div className="space-y-4">
          <FormField label="نام کاربری یا ایمیل" hint="حداقل ۳ کاراکتر وارد کنید.">
            <TextInput
              value={friendIdentifier}
              onChange={(event) => setFriendIdentifier(event.target.value)}
              placeholder="username یا name@example.com"
              maxLength={254}
              autoFocus
            />
          </FormField>

          {friendIdentifier.trim().length >= 3 && friendIdentifier.trim() !== debouncedFriendIdentifier && (
            <p className="rounded-xl bg-surface-container-low p-3 text-sm text-on-surface-variant">در حال جست‌وجو...</p>
          )}

          {debouncedFriendIdentifier.length >= 3 && friendIdentifier.trim() === debouncedFriendIdentifier && (
            <QueryState
              isLoading={userSearchQuery.isLoading}
              isError={userSearchQuery.isError}
              error={userSearchQuery.error}
              onRetry={() => userSearchQuery.refetch()}
            >
              {(userSearchQuery.data?.users || []).length > 0 ? (
                <div className="space-y-2">
                  {(userSearchQuery.data?.users || []).map((user) => (
                    <div key={user.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <PersonAvatar person={user} online={user.is_online} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{user.display_name}</p>
                          <p className="text-xs text-on-surface-variant">@{user.username}</p>
                          {user.relationship_status && user.relationship_status !== "none" && (
                            <p className="mt-1 text-xs text-primary">{user.relationship_status === "friends" ? "دوست شما" : user.relationship_status === "outgoing" ? "درخواست ارسال شده" : user.relationship_status === "incoming" ? "برای شما درخواست فرستاده" : "وضعیت قبلی درخواست"}</p>
                          )}
                        </div>
                      </div>
                      <PrimaryButton
                        disabled={!user.can_send_request || sendFriendRequestMutation.isPending}
                        onClick={() => sendFriendRequestMutation.mutate(user.username)}
                      >
                        {user.relationship_status === "friends" ? "دوست هستید" : user.relationship_status === "outgoing" ? "در انتظار" : user.relationship_status === "incoming" ? "درخواست دریافتی" : "ارسال درخواست"}
                      </PrimaryButton>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon="person_search" title="کاربری پیدا نشد" description="عبارت دیگری جست‌وجو کنید یا نام کاربری را دقیق‌تر وارد کنید." />
              )}
            </QueryState>
          )}

          {sendFriendRequestMutation.isError && <p className="rounded-xl bg-error-container/40 p-3 text-sm text-on-error-container">{getErrorMessage(sendFriendRequestMutation.error)}</p>}
          {sendFriendRequestMutation.isSuccess && <p className="rounded-xl bg-secondary-container/30 p-3 text-sm text-on-secondary-container">{sendFriendRequestMutation.data?.message || "درخواست ارسال شد."}</p>}

          <div className="flex justify-end">
            <SecondaryButton onClick={closeAddFriend}>بستن</SecondaryButton>
          </div>
        </div>
      </Modal>

    </div>
  );
}

export default FriendsAndGroupsPage;
