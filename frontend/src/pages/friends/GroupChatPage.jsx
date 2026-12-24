import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router-dom";
import communityService from "../../services/communityService";
import RealtimeChatPanel from "../../components/chat/RealtimeChatPanel";

function errorText(error) {
  return error?.response?.data?.message || error?.response?.data?.detail || error?.message || "عملیات انجام نشد.";
}

export default function GroupChatPage() {
  const { groupId } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const groupQuery = useQuery({
    queryKey: ["community", "group-detail", groupId],
    queryFn: () => communityService.getGroupDetail(groupId),
    enabled: Boolean(groupId),
    initialData: location.state?.group ? { success: true, group: location.state.group } : undefined,
    select: (response) => response?.group || response,
    staleTime: 0,
  });
  const joinMutation = useMutation({
    mutationFn: () => communityService.joinGroup(groupId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["community", "group-detail", groupId] }),
        queryClient.invalidateQueries({ queryKey: ["community", "groups"] }),
        queryClient.invalidateQueries({ queryKey: ["community", "explore-groups"] }),
        queryClient.invalidateQueries({ queryKey: ["community", "overview"] }),
      ]);
    },
  });
  const group = groupQuery.data;
  const isMember = Boolean(
    group?.is_member ||
    group?.membership_status === "active" ||
    ["owner", "admin", "member"].includes(group?.my_role)
  );
  const isRequested = group?.membership_status === "requested";

  return (
    <div dir="rtl" className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-secondary">جامعه LEVEL UP</p>
          <h1 className="mt-1 text-xl font-extrabold text-on-surface">{group?.name || "گفت‌وگوی گروه"}</h1>
          <p className="mt-1 text-xs text-on-surface-variant">گفت‌وگوی اعضای فعال گروه به‌صورت زنده</p>
        </div>
        <Link to="/friends-and-groups" className="rounded-xl bg-surface-container px-4 py-2.5 text-xs font-bold text-on-surface-variant">بازگشت به گروه‌ها</Link>
      </div>

      {groupQuery.isLoading ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-on-surface-variant">در حال دریافت اطلاعات گروه...</div>
      ) : null}

      {groupQuery.isError ? (
        <div className="rounded-2xl bg-error-container/40 p-5 text-xs text-on-error-container">
          {errorText(groupQuery.error)}
          <button type="button" onClick={() => groupQuery.refetch()} className="mr-2 font-bold underline">تلاش دوباره</button>
        </div>
      ) : null}

      {group && !groupQuery.isLoading && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-4 shadow-sm">
            <div>
              <p className="text-sm font-bold text-on-surface">{group.description || "برای این گروه توضیحی ثبت نشده است."}</p>
              <p className="mt-1 text-[10px] text-on-surface-variant">
                {Number(group.member_count || 0).toLocaleString("fa-IR")} عضو · {group.visibility === "public" ? "عمومی" : "خصوصی"}
              </p>
            </div>
            {isMember && (
              <span className="rounded-full bg-primary-fixed px-3 py-1 text-[10px] font-bold text-primary">
                {group.my_role === "owner" ? "مالک" : group.my_role === "admin" ? "مدیر" : "عضو"}
              </span>
            )}
          </div>

          {isMember ? (
            <RealtimeChatPanel roomType="group" roomId={groupId} title={`گفت‌وگوی ${group.name}`} embedded />
          ) : (
            <section className="rounded-2xl border border-outline-variant/30 bg-white p-8 text-center shadow-sm">
              <span className="material-symbols-outlined text-4xl text-primary">lock</span>
              <h2 className="mt-3 text-base font-extrabold text-on-surface">برای مشاهده گفت‌وگو باید عضو گروه باشی</h2>
              <p className="mt-2 text-xs leading-6 text-on-surface-variant">
                {isRequested
                  ? "درخواست عضویت شما ثبت شده و پس از تأیید مدیر گروه، امکان مشاهده پیام‌ها فعال می‌شود."
                  : group.visibility === "public"
                    ? "با عضویت در گروه، تاریخچه پیام‌ها و گفت‌وگوی زنده در دسترس قرار می‌گیرد."
                    : "این گروه خصوصی است. برای دسترسی باید دعوت‌نامه دریافت کنی یا درخواست عضویتت تأیید شود."}
              </p>
              {group.visibility === "public" && !isRequested && (
                <button
                  type="button"
                  onClick={() => joinMutation.mutate()}
                  disabled={joinMutation.isPending || group.is_full}
                  className="mt-5 rounded-xl bg-primary px-5 py-3 text-xs font-bold text-white disabled:opacity-40"
                >
                  {joinMutation.isPending ? "در حال عضویت..." : group.is_full ? "ظرفیت گروه تکمیل است" : "عضویت در گروه و ورود به چت"}
                </button>
              )}
              {joinMutation.isError && <p className="mt-3 text-xs text-error">{errorText(joinMutation.error)}</p>}
              {isRequested && <span className="mt-4 inline-flex rounded-full bg-amber-100 px-3 py-1.5 text-[10px] font-bold text-amber-800">در انتظار تأیید مدیر</span>}
            </section>
          )}
        </>
      )}
    </div>
  );
}
