import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import challengeService from "../../services/challengeService";
import communityService from "../../services/communityService";
import realtimeService from "../../services/realtimeService";

function formatMessageTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(date);
}

function getErrorMessage(error) {
  return error?.response?.data?.message || error?.message || "عملیات چت انجام نشد.";
}

function messageApi(roomType) {
  return roomType === "group"
    ? {
        get: communityService.getGroupMessages,
        send: communityService.sendGroupMessage,
        update: communityService.updateGroupMessage,
        remove: communityService.deleteGroupMessage,
      }
    : {
        get: challengeService.getMessages,
        send: challengeService.sendMessage,
        update: challengeService.updateMessage,
        remove: challengeService.deleteMessage,
      };
}

export default function RealtimeChatPanel({
  roomType,
  roomId,
  title = "گفت‌وگو",
  embedded = false,
  onClose,
}) {
  const queryClient = useQueryClient();
  const api = useMemo(() => messageApi(roomType), [roomType]);
  const queryKey = useMemo(() => ["realtime-chat", roomType, roomId], [roomType, roomId]);
  const [body, setBody] = useState("");
  const [connectionState, setConnectionState] = useState("connecting");
  const [connectionMessage, setConnectionMessage] = useState("");
  const [typingUsers, setTypingUsers] = useState({});
  const [membersOpen, setMembersOpen] = useState(false);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [inviteFriendId, setInviteFriendId] = useState("");
  const socketRef = useRef(null);
  const typingTimerRef = useRef(null);
  const isTypingRef = useRef(false);
  const bottomRef = useRef(null);

  const groupDetailQuery = useQuery({
    queryKey: ["community", "group-detail", roomId],
    queryFn: () => communityService.getGroupDetail(roomId),
    enabled: roomType === "group" && Boolean(roomId) && membersOpen,
    select: (response) => response?.group || response,
  });
  const groupMembersQuery = useQuery({
    queryKey: ["community", "group-members", roomId],
    queryFn: () => communityService.getGroupMembers(roomId, { page: 1, page_size: 50 }),
    enabled: roomType === "group" && Boolean(roomId) && membersOpen,
  });
  const friendsQuery = useQuery({
    queryKey: ["community", "friends", "invite-list"],
    queryFn: () => communityService.getFriends({ page: 1, page_size: 50 }),
    enabled: roomType === "group" && membersOpen,
  });
  const inviteMutation = useMutation({
    mutationFn: (friendId) => communityService.inviteFriendToGroup(roomId, friendId),
    onSuccess: async () => {
      setInviteFriendId("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["community", "group-members", roomId] }),
        queryClient.invalidateQueries({ queryKey: ["community", "group-detail", roomId] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
    },
  });

  const messagesQuery = useQuery({
    queryKey,
    queryFn: async () => {
      const response = await api.get(roomId, { page: 1, page_size: 50 });
      if (!response?.success || !Array.isArray(response.messages)) {
        throw new Error(response?.message || "دریافت تاریخچه گفت‌وگو ناموفق بود.");
      }
      return {
        messages: [...response.messages].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        ),
        next_page: response.next_page ?? null,
      };
    },
    enabled: Boolean(roomId),
    staleTime: 10_000,
  });

  const sendFallbackMutation = useMutation({
    mutationFn: (text) => api.send(roomId, text),
    onSuccess: (response) => {
      const message = response?.chat_message;
      if (message) {
        queryClient.setQueryData(queryKey, (old = { messages: [], next_page: null }) => {
          const current = Array.isArray(old) ? old : (old.messages || []);
          const next = current.filter((item) => item.id !== message.id);
          return {
            ...(Array.isArray(old) ? {} : old),
            messages: [...next, message].sort(
              (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            ),
          };
        });
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ messageId, text }) => api.update(roomId, messageId, text),
    onSuccess: (response) => {
      const message = response?.chat_message;
      if (!message?.id) return;
      queryClient.setQueryData(queryKey, (old = { messages: [], next_page: null }) => ({
        ...(Array.isArray(old) ? {} : old),
        messages: (Array.isArray(old) ? old : (old.messages || [])).map((item) => item.id === message.id ? message : item),
      }));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (messageId) => api.remove(roomId, messageId),
    onSuccess: (_, messageId) => {
      queryClient.setQueryData(queryKey, (old = { messages: [], next_page: null }) => ({
        ...(Array.isArray(old) ? {} : old),
        messages: (Array.isArray(old) ? old : (old.messages || [])).filter((item) => item.id !== messageId),
      }));
    },
  });

  const loadOlderMutation = useMutation({
    mutationFn: (page) => api.get(roomId, { page, page_size: 50 }),
    onSuccess: (response) => {
      if (!Array.isArray(response?.messages)) return;
      queryClient.setQueryData(queryKey, (old = { messages: [], next_page: null }) => {
        const current = Array.isArray(old) ? old : (old.messages || []);
        const unique = new Map(current.map((item) => [item.id, item]));
        response.messages.forEach((item) => unique.set(item.id, item));
        return {
          ...(Array.isArray(old) ? {} : old),
          messages: [...unique.values()].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()),
          next_page: response.next_page ?? null,
        };
      });
    },
  });

  const applyIncoming = useCallback((event) => {
    if (!event || typeof event !== "object") return;
    if (event.type === "connection.ready") {
      setConnectionState("connected");
      setConnectionMessage("ارتباط زنده برقرار است.");
      queryClient.invalidateQueries({ queryKey });
      return;
    }
    if (event.type === "pong" || event.type === "message.accepted") return;
    if (event.type === "error") {
      setConnectionMessage(event.message || "خطای ارتباط زنده.");
      return;
    }
    if (event.type === "typing.start" || event.type === "typing.stop") {
      const userId = String(event.user_id || "");
      if (!userId) return;
      setTypingUsers((previous) => {
        const next = { ...previous };
        if (event.type === "typing.start") next[userId] = event.username || "یکی از اعضا";
        else delete next[userId];
        return next;
      });
      return;
    }

    const message = event.chat_message;
    if (event.type === "message.created" && message?.id) {
      queryClient.setQueryData(queryKey, (old = { messages: [], next_page: null }) => {
        const current = Array.isArray(old) ? old : (old.messages || []);
        if (current.some((item) => item.id === message.id)) return old;
        return {
          ...(Array.isArray(old) ? {} : old),
          messages: [...current, message].sort(
            (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          ),
        };
      });
    } else if (event.type === "message.updated" && message?.id) {
      queryClient.setQueryData(queryKey, (old = { messages: [], next_page: null }) => ({
        ...(Array.isArray(old) ? {} : old),
        messages: (Array.isArray(old) ? old : (old.messages || [])).map((item) => item.id === message.id ? message : item),
      }));
    } else if (event.type === "message.deleted") {
      const messageId = event.message_id || message?.id;
      if (messageId) {
        queryClient.setQueryData(queryKey, (old = { messages: [], next_page: null }) => ({
          ...(Array.isArray(old) ? {} : old),
          messages: (Array.isArray(old) ? old : (old.messages || [])).filter((item) => item.id !== messageId),
        }));
      }
    }
  }, [queryClient, queryKey]);

  useEffect(() => {
    let cancelled = false;
    let socket = null;
    let pingInterval = null;

    const connect = async () => {
      setConnectionState("connecting");
      setConnectionMessage("در حال اتصال به گفت‌وگوی زنده...");
      try {
        const ticketResponse = await realtimeService.createTicket();
        if (cancelled) return;
        const path = roomType === "group"
          ? `/ws/community/groups/${roomId}/chat/`
          : `/ws/challenges/${roomId}/chat/`;
        socket = realtimeService.createSocket(path, ticketResponse.ticket);
        socketRef.current = socket;

        socket.onopen = () => {
          if (cancelled) return;
          setConnectionState("connected");
          setConnectionMessage("ارتباط زنده برقرار شد.");
          pingInterval = window.setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "ping" }));
          }, 25_000);
        };
        socket.onmessage = (event) => {
          try { applyIncoming(JSON.parse(event.data)); } catch { /* ignore malformed frames */ }
        };
        socket.onerror = () => {
          setConnectionState("error");
          setConnectionMessage("اتصال زنده برقرار نشد؛ امکان ارسال از طریق API معمولی حفظ شده است.");
        };
        socket.onclose = (event) => {
          if (pingInterval) window.clearInterval(pingInterval);
          if (cancelled) return;
          setConnectionState("disconnected");
          if ([4401, 4403, 4404, 4406].includes(event.code)) {
            setConnectionMessage("دسترسی زنده به این گفت‌وگو مجاز نیست. عضویت فعال و مجوز اتصال را بررسی کن.");
          } else {
            setConnectionMessage("ارتباط زنده قطع شد؛ برای ارسال پیام از API پشتیبان استفاده می‌شود.");
          }
        };
      } catch (error) {
        if (!cancelled) {
          setConnectionState("error");
          setConnectionMessage(getErrorMessage(error));
        }
      }
    };

    if (roomId) connect();
    return () => {
      cancelled = true;
      if (pingInterval) window.clearInterval(pingInterval);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (socket && socket.readyState <= WebSocket.OPEN) socket.close(1000, "chat panel closed");
      socketRef.current = null;
    };
  }, [roomId, roomType, applyIncoming, connectionAttempt]);

  const messages = messagesQuery.data?.messages || [];
  const latestMessageId = messages.length ? messages[messages.length - 1].id : null;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [latestMessageId]);

  const sendTyping = (nextBody) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      if (nextBody.trim() && !isTypingRef.current) {
        socket.send(JSON.stringify({ type: "typing.start" }));
        isTypingRef.current = true;
      }
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        if (isTypingRef.current && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "typing.stop" }));
        }
        isTypingRef.current = false;
      }, 1200);
    }
  };

  const stopTyping = () => {
    const socket = socketRef.current;
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    if (isTypingRef.current && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "typing.stop" }));
    }
    isTypingRef.current = false;
  };

  const handleSend = (event) => {
    event.preventDefault();
    const text = body.trim();
    if (!text || text.length > 2000) return;
    stopTyping();
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "message.send", body: text }));
      setBody("");
    } else {
      sendFallbackMutation.mutate(text, { onSuccess: () => setBody("") });
    }
  };

  const handleEdit = (message) => {
    const next = window.prompt("متن جدید پیام:", message.body || "");
    if (next === null || next.trim() === message.body || !next.trim()) return;
    updateMutation.mutate({ messageId: message.id, text: next.trim() });
  };

  const handleDelete = (message) => {
    if (!window.confirm("این پیام حذف شود؟")) return;
    deleteMutation.mutate(message.id);
  };

  const typingNames = Object.values(typingUsers);

  const content = (
    <section className={`flex min-h-[480px] flex-col overflow-hidden rounded-2xl border border-outline-variant/30 bg-white shadow-sm ${embedded ? "" : "h-[min(82vh,760px)] w-full max-w-3xl"}`} dir="rtl">
      <header className="flex items-center justify-between gap-3 border-b border-outline-variant/20 bg-surface-container-lowest px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-extrabold text-on-surface">{title}</h2>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-on-surface-variant">
            <span className={`h-2 w-2 rounded-full ${connectionState === "connected" ? "bg-secondary" : connectionState === "connecting" ? "animate-pulse bg-amber-500" : "bg-outline"}`} />
            {connectionState === "connected" ? "آنلاین" : connectionState === "connecting" ? "در حال اتصال" : "اتصال زنده قطع است"}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {roomType === "group" && (
            <button type="button" onClick={() => setMembersOpen((value) => !value)} className={`rounded-lg px-2.5 py-2 text-[10px] font-bold ${membersOpen ? "bg-primary-fixed text-primary" : "bg-surface-container-low text-on-surface-variant"}`}>
              <span className="material-symbols-outlined ml-1 align-middle text-base">groups</span>
              اعضا {groupMembersQuery.data?.count != null ? `(${groupMembersQuery.data.count})` : ""}
            </button>
          )}
          {connectionState !== "connected" && (
            <button type="button" onClick={() => setConnectionAttempt((value) => value + 1)} className="rounded-lg bg-primary-fixed px-2.5 py-2 text-[10px] font-bold text-primary">اتصال مجدد</button>
          )}
          {!embedded && onClose && (
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container" aria-label="بستن گفت‌وگو">
            <span className="material-symbols-outlined">close</span>
          </button>
          )}
        </div>
      </header>

      {membersOpen && roomType === "group" && (
        <section className="border-b border-outline-variant/20 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="text-xs font-extrabold text-on-surface">اعضای گروه</h3><p className="mt-1 text-[10px] text-on-surface-variant">اعضای فعال و وضعیت حضور</p></div>
            {(["owner", "admin"].includes(groupDetailQuery.data?.my_role)) && (
              <form onSubmit={(event) => { event.preventDefault(); if (inviteFriendId) inviteMutation.mutate(inviteFriendId); }} className="flex min-w-0 gap-2">
                <select value={inviteFriendId} onChange={(event) => setInviteFriendId(event.target.value)} className="max-w-[180px] rounded-lg bg-surface-container-low px-2 py-2 text-[10px] outline-none">
                  <option value="">دعوت دوست...</option>
                  {(friendsQuery.data?.friends || []).filter((friend) => !(groupMembersQuery.data?.members || []).some((member) => member.id === friend.id)).map((friend) => <option key={friend.id} value={friend.id}>{friend.display_name || friend.username}</option>)}
                </select>
                <button type="submit" disabled={!inviteFriendId || inviteMutation.isPending} className="rounded-lg bg-primary px-3 py-2 text-[10px] font-bold text-white disabled:opacity-40">دعوت</button>
              </form>
            )}
          </div>
          {groupMembersQuery.isLoading ? <p className="mt-3 text-xs text-on-surface-variant">در حال دریافت اعضا...</p> : groupMembersQuery.isError ? <p className="mt-3 text-xs text-error">دریافت اعضا ناموفق بود.</p> : (
            <div className="mt-3 flex flex-wrap gap-2">
              {(groupMembersQuery.data?.members || []).map((member) => <div key={member.id} className="flex items-center gap-2 rounded-xl bg-surface-container-low px-2.5 py-2"><span className="relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-primary-fixed text-[10px] font-bold text-primary">{member.avatar_url ? <img src={member.avatar_url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : (member.display_name || member.username || "?").slice(0, 1)}</span><span className="text-[10px] font-semibold text-on-surface">{member.display_name || member.username}</span><span className="text-[9px] text-outline">{member.role === "owner" ? "مالک" : member.role === "admin" ? "مدیر" : "عضو"}</span><span className={`h-1.5 w-1.5 rounded-full ${member.is_online ? "bg-secondary" : "bg-outline-variant"}`} /><span className="text-[9px] text-on-surface-variant">{member.is_online ? "آنلاین" : member.last_seen_at ? `آخرین حضور ${formatMessageTime(member.last_seen_at)}` : "آفلاین"}</span></div>)}
            </div>
          )}
          {inviteMutation.isError && <p className="mt-2 text-[10px] text-error">{getErrorMessage(inviteMutation.error)}</p>}
          {inviteMutation.isSuccess && <p className="mt-2 text-[10px] text-secondary">دعوت‌نامه ارسال شد.</p>}
        </section>
      )}

      {connectionMessage && connectionState !== "connected" && (
        <p className="border-b border-outline-variant/20 bg-surface-container-low px-4 py-2 text-[11px] leading-5 text-on-surface-variant">{connectionMessage}</p>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto bg-surface-container-low/40 p-4">
        {messagesQuery.data?.next_page && !messagesQuery.isLoading && (
          <div className="text-center">
            <button type="button" onClick={() => loadOlderMutation.mutate(messagesQuery.data.next_page)} disabled={loadOlderMutation.isPending} className="rounded-full bg-white px-4 py-2 text-[10px] font-bold text-primary shadow-sm disabled:opacity-40">{loadOlderMutation.isPending ? "در حال دریافت پیام‌های قدیمی‌تر..." : "نمایش پیام‌های قدیمی‌تر"}</button>
          </div>
        )}
        {loadOlderMutation.isError && <p className="text-center text-[10px] text-error">{getErrorMessage(loadOlderMutation.error)}</p>}
        {messagesQuery.isLoading ? (
          <div className="py-10 text-center text-sm text-on-surface-variant">در حال دریافت پیام‌ها...</div>
        ) : messagesQuery.isError ? (
          <div className="rounded-xl bg-error-container/40 p-4 text-sm text-on-error-container">
            {getErrorMessage(messagesQuery.error)}
            <button type="button" className="mr-2 font-bold underline" onClick={() => messagesQuery.refetch()}>تلاش مجدد</button>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full min-h-56 flex-col items-center justify-center text-center">
            <span className="material-symbols-outlined text-4xl text-outline">forum</span>
            <p className="mt-3 text-sm font-bold text-on-surface">هنوز پیامی ثبت نشده است</p>
            <p className="mt-1 text-xs text-on-surface-variant">اولین پیام را ارسال کن و گفت‌وگو را شروع کن.</p>
          </div>
        ) : messages.map((message) => (
          <article key={message.id} className={`flex ${message.is_mine ? "justify-start" : "justify-end"}`}>
            <div className={`max-w-[88%] rounded-2xl px-3 py-2.5 shadow-sm ${message.is_mine ? "rounded-tr-sm bg-primary text-white" : "rounded-tl-sm bg-white text-on-surface"}`}>
              <div className={`mb-1 flex flex-wrap items-center gap-2 text-[10px] ${message.is_mine ? "text-white/75" : "text-on-surface-variant"}`}>
                <strong>{message.is_mine ? "شما" : message.sender?.display_name || message.sender?.username || "کاربر"}</strong>
                <time>{formatMessageTime(message.created_at)}</time>
                {message.updated_at && message.updated_at !== message.created_at && <span>ویرایش‌شده</span>}
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-7">{message.body}</p>
              {message.is_mine && !message.is_deleted && (
                <div className="mt-2 flex justify-end gap-3 text-[10px] text-white/75">
                  <button type="button" onClick={() => handleEdit(message)} className="hover:text-white">ویرایش</button>
                  <button type="button" onClick={() => handleDelete(message)} className="hover:text-white">حذف</button>
                </div>
              )}
            </div>
          </article>
        ))}
        <div ref={bottomRef} />
      </div>

      {typingNames.length > 0 && (
        <p className="border-t border-outline-variant/20 bg-white px-4 py-2 text-[11px] text-secondary">{typingNames.join("، ")} در حال نوشتن است...</p>
      )}

      {(updateMutation.isError || deleteMutation.isError || sendFallbackMutation.isError) && (
        <p className="bg-error-container/40 px-4 py-2 text-xs text-on-error-container">
          {getErrorMessage(updateMutation.error || deleteMutation.error || sendFallbackMutation.error)}
        </p>
      )}

      <form onSubmit={handleSend} className="flex items-end gap-2 border-t border-outline-variant/20 bg-white p-3">
        <textarea
          value={body}
          onChange={(event) => { setBody(event.target.value); sendTyping(event.target.value); }}
          onBlur={stopTyping}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); handleSend(event); }
          }}
          rows={2}
          maxLength={2000}
          placeholder="پیامت را بنویس..."
          className="max-h-28 min-h-12 flex-1 resize-y rounded-xl bg-surface-container-low px-3 py-2 text-sm leading-6 text-on-surface outline-none focus:ring-2 focus:ring-primary/20"
        />
        <button type="submit" disabled={!body.trim() || sendFallbackMutation.isPending} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-white transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-40" aria-label="ارسال پیام">
          <span className="material-symbols-outlined">send</span>
        </button>
      </form>
      <p className="px-4 pb-2 text-[10px] text-on-surface-variant">حداکثر ۲۰۰۰ نویسه · متن پیام در سرور ذخیره می‌شود.</p>
    </section>
  );

  if (embedded) return content;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      {content}
    </div>
  );
}
