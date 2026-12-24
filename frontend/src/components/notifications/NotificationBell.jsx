import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import notificationService from "../../services/notificationService";

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(date);
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: notificationService.getUnreadCount,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const listQuery = useQuery({
    queryKey: ["notifications", "list", "latest"],
    queryFn: () => notificationService.getList({ page: 1, page_size: 8, unread_only: false }),
    enabled: open,
    staleTime: 10_000,
  });
  const markReadMutation = useMutation({
    mutationFn: notificationService.markRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
  const markAllMutation = useMutation({
    mutationFn: notificationService.markAllRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const unreadCount = Number(unreadQuery.data?.unread_count || 0);
  const notifications = listQuery.data?.notifications || [];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="اعلان‌ها"
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl text-on-surface-variant transition hover:bg-surface-container"
      >
        <span className="material-symbols-outlined text-xl">notifications</span>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "۹۹+" : unreadCount.toLocaleString("fa-IR")}
          </span>
        )}
      </button>

      {open && (
        <>
          <button type="button" aria-label="بستن اعلان‌ها" className="fixed inset-0 z-[69] cursor-default" onClick={() => setOpen(false)} />
          <section className="absolute left-0 top-12 z-[70] w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-outline-variant/30 bg-white shadow-xl" dir="rtl">
            <header className="flex items-center justify-between gap-3 border-b border-outline-variant/20 px-4 py-3">
              <div>
                <h3 className="text-sm font-extrabold text-on-surface">اعلان‌ها</h3>
                <p className="mt-0.5 text-[11px] text-on-surface-variant">{unreadCount.toLocaleString("fa-IR")} اعلان خوانده‌نشده</p>
              </div>
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                disabled={unreadCount === 0 || markAllMutation.isPending}
                className="text-xs font-bold text-primary disabled:opacity-40"
              >
                خواندن همه
              </button>
            </header>
            <div className="max-h-[min(65vh,460px)] overflow-y-auto">
              {listQuery.isLoading ? (
                <p className="p-6 text-center text-xs text-on-surface-variant">در حال دریافت اعلان‌ها...</p>
              ) : listQuery.isError ? (
                <div className="p-5 text-center text-xs text-error">دریافت اعلان‌ها ناموفق بود. <button className="font-bold underline" onClick={() => listQuery.refetch()}>تلاش مجدد</button></div>
              ) : notifications.length === 0 ? (
                <div className="p-8 text-center">
                  <span className="material-symbols-outlined text-3xl text-outline">notifications_off</span>
                  <p className="mt-2 text-sm font-bold text-on-surface">اعلانی وجود ندارد</p>
                  <p className="mt-1 text-xs text-on-surface-variant">اعلان‌های جدید در این قسمت نمایش داده می‌شوند.</p>
                </div>
              ) : notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { if (!item.read_at) markReadMutation.mutate(item.id); }}
                  className={`block w-full border-b border-outline-variant/10 px-4 py-3 text-right transition hover:bg-surface-container-low ${item.read_at ? "bg-white" : "bg-primary-fixed/20"}`}
                >
                  <div className="flex items-start gap-2">
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.read_at ? "bg-outline-variant" : "bg-primary"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-on-surface">{item.title}</span>
                      <span className="mt-1 block whitespace-pre-wrap text-xs leading-6 text-on-surface-variant">{item.body}</span>
                      <span className="mt-1 block text-[10px] text-outline">{formatTime(item.created_at)}</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
