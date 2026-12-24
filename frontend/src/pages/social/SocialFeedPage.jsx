import { useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import socialFeedService from "../../services/socialFeedService";
import communityService from "../../services/communityService";

const FILTERS = [
  ["all", "همه فعالیت‌ها", "dynamic_feed"],
  ["groups", "گروه‌های من", "groups"],
  ["achievements", "دستاوردها", "workspace_premium"],
  ["challenges", "چالش‌ها", "flag"],
];
const CONTEXTS = [["goal", "هدف"], ["challenge", "چالش"], ["focus", "تمرکز"]];
const REACTIONS = [["cheer", "👏", "تشویق"], ["inspiring", "💡", "الهام‌بخش"], ["fire", "🔥", "آتشین"]];

function n(value) { return Number(value || 0).toLocaleString("fa-IR"); }
function when(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
function errorText(error) { return error?.response?.data?.message || error?.message || "عملیات انجام نشد."; }

function Author({ person }) {
  const name = person?.display_name || person?.username || "کاربر LEVEL UP";
  return <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-fixed text-sm font-bold text-primary">{person?.avatar_url ? <img src={person.avatar_url} alt={name} className="h-full w-full object-cover" /> : name.slice(0, 1)}</div>;
}

function CommentsPanel({ post, queryClient }) {
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const queryKey = ["social", "comments", post.id];
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const response = await socialFeedService.getComments(post.id, { page: 1, page_size: 50 });
      if (!response?.success) throw new Error(response?.message || "دریافت دیدگاه‌ها ناموفق بود.");
      return response.comments || [];
    },
    staleTime: 10_000,
  });
  const createMutation = useMutation({
    mutationFn: () => socialFeedService.createComment(post.id, { body: body.trim(), ...(replyTo ? { parent_comment_id: replyTo } : {}) }),
    onSuccess: () => { setBody(""); setReplyTo(null); queryClient.invalidateQueries({ queryKey }); queryClient.invalidateQueries({ queryKey: ["social", "feed"] }); },
  });
  const updateMutation = useMutation({
    mutationFn: ({ commentId, text }) => socialFeedService.updateComment(commentId, text),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
  const deleteMutation = useMutation({
    mutationFn: socialFeedService.deleteComment,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey }); queryClient.invalidateQueries({ queryKey: ["social", "feed"] }); },
  });
  const comments = query.data || [];
  const roots = comments.filter((item) => !item.parent_comment_id);
  const replies = comments.filter((item) => item.parent_comment_id);

  const renderComment = (comment, isReply = false) => (
    <div key={comment.id} className={`flex gap-2 ${isReply ? "mr-8 mt-2" : "mt-3"}`}>
      <Author person={comment.author} />
      <div className="min-w-0 flex-1 rounded-xl bg-surface-container-low p-3">
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-on-surface">{comment.author?.display_name || comment.author?.username || "کاربر"}</span><span className="text-[10px] text-outline">{when(comment.created_at)}</span></div>
        <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-6 text-on-surface-variant">{comment.body}</p>
        <div className="mt-2 flex flex-wrap gap-3 text-[10px] font-semibold text-primary">
          {!isReply && <button type="button" onClick={() => setReplyTo(comment.id)}>پاسخ</button>}
          {comment.is_mine && <button type="button" onClick={() => { const text = window.prompt("متن جدید دیدگاه:", comment.body); if (text?.trim() && text.trim() !== comment.body) updateMutation.mutate({ commentId: comment.id, text: text.trim() }); }}>ویرایش</button>}
          {comment.is_mine && <button type="button" onClick={() => { if (window.confirm("دیدگاه حذف شود؟")) deleteMutation.mutate(comment.id); }}>حذف</button>}
        </div>
        {replies.filter((reply) => reply.parent_comment_id === comment.id).map((reply) => renderComment(reply, true))}
      </div>
    </div>
  );

  return (
    <div className="mt-4 border-t border-outline-variant/20 pt-4">
      {query.isLoading ? <p className="text-xs text-on-surface-variant">در حال دریافت دیدگاه‌ها...</p> : query.isError ? <p className="text-xs text-error">{errorText(query.error)} <button onClick={() => query.refetch()} className="font-bold underline">تلاش دوباره</button></p> : roots.length === 0 ? <p className="text-xs text-on-surface-variant">هنوز دیدگاهی ثبت نشده است.</p> : roots.map((comment) => renderComment(comment))}
      {replyTo && <div className="mt-3 flex items-center justify-between rounded-lg bg-primary-fixed/40 px-3 py-2 text-[10px] text-primary"><span>در حال پاسخ به دیدگاه</span><button type="button" onClick={() => setReplyTo(null)} className="font-bold">لغو پاسخ</button></div>}
      <form onSubmit={(event) => { event.preventDefault(); if (body.trim()) createMutation.mutate(); }} className="mt-3 flex gap-2">
        <input value={body} onChange={(event) => setBody(event.target.value)} maxLength={500} placeholder={replyTo ? "پاسخ خود را بنویس..." : "دیدگاه خود را بنویس..."} className="min-w-0 flex-1 rounded-xl bg-surface-container-low px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-primary/20" />
        <button type="submit" disabled={!body.trim() || createMutation.isPending} className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-40">ارسال</button>
      </form>
      {(createMutation.isError || updateMutation.isError || deleteMutation.isError) && <p className="mt-2 text-[10px] text-error">{errorText(createMutation.error || updateMutation.error || deleteMutation.error)}</p>}
    </div>
  );
}

function PostCard({ post, queryClient }) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const reactionMutation = useMutation({
    mutationFn: (reaction) => reaction ? socialFeedService.toggleReaction(post.id, reaction) : socialFeedService.removeReaction(post.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["social", "feed"] }),
  });
  const deleteMutation = useMutation({
    mutationFn: () => socialFeedService.deletePost(post.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["social"] }),
  });
  const updateMutation = useMutation({
    mutationFn: (content) => socialFeedService.updatePost(post.id, { content }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["social", "feed"] }),
  });

  return (
    <article className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
      <header className="flex items-start gap-3">
        <Author person={post.author} />
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-extrabold text-on-surface">{post.author?.display_name || post.author?.username || "کاربر"}</p><p className="mt-1 text-[10px] text-on-surface-variant">{when(post.created_at)} · {({ public: "عمومی", friends: "دوستان", private: "خصوصی", group: "گروهی" })[post.visibility] || post.visibility}</p></div>
        {post.is_mine && <div className="flex gap-2 text-[10px] font-bold text-primary"><button type="button" onClick={() => { const text = window.prompt("متن جدید پست:", post.content); if (text?.trim() && text.trim() !== post.content) updateMutation.mutate(text.trim()); }}>ویرایش</button><button type="button" onClick={() => { if (window.confirm("پست حذف شود؟")) deleteMutation.mutate(); }} className="text-error">حذف</button></div>}
      </header>
      <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-8 text-on-surface">{post.content}</p>
      {post.context_tags?.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{post.context_tags.map((tag) => <span key={tag} className="rounded-full bg-primary-fixed/60 px-2.5 py-1 text-[10px] font-semibold text-primary">#{({ goal: "هدف", challenge: "چالش", focus: "تمرکز" })[tag] || tag}</span>)}</div>}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-outline-variant/15 pt-3">
        {REACTIONS.map(([id, emoji, label]) => <button key={id} type="button" onClick={() => reactionMutation.mutate(post.my_reaction === id ? null : id)} className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${post.my_reaction === id ? "bg-primary-fixed text-primary" : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"}`} title={label}>{emoji} {n(post.reaction_counts?.[id])}</button>)}
        <button type="button" onClick={() => setCommentsOpen((value) => !value)} className="mr-auto inline-flex items-center gap-1 rounded-xl bg-surface-container-low px-3 py-2 text-xs font-semibold text-on-surface-variant"><span className="material-symbols-outlined text-base">chat_bubble_outline</span>{n(post.comments_count)} دیدگاه</button>
      </div>
      {(reactionMutation.isError || deleteMutation.isError || updateMutation.isError) && <p className="mt-2 text-[10px] text-error">{errorText(reactionMutation.error || deleteMutation.error || updateMutation.error)}</p>}
      {commentsOpen && <CommentsPanel post={post} queryClient={queryClient} />}
    </article>
  );
}

export default function SocialFeedPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState("friends");
  const [contexts, setContexts] = useState([]);
  const [groupId, setGroupId] = useState("");
  const groupsQuery = useQuery({
    queryKey: ["community", "groups", "social-composer"],
    queryFn: () => communityService.getMyGroups({ page: 1, page_size: 50 }),
    enabled: visibility === "group",
    staleTime: 30_000,
  });
  const summaryQuery = useQuery({ queryKey: ["social", "summary"], queryFn: socialFeedService.getSummary, staleTime: 20_000 });
  const feedQuery = useInfiniteQuery({
    queryKey: ["social", "feed", filter],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const response = await socialFeedService.getFeed({ filter, page: pageParam, page_size: 30 });
      if (!response?.success) throw new Error(response?.message || "دریافت فید ناموفق بود.");
      return response;
    },
    getNextPageParam: (lastPage) => lastPage?.next_page || undefined,
    staleTime: 15_000,
  });
  const createMutation = useMutation({
    mutationFn: () => socialFeedService.createPost({ content: content.trim(), visibility, context_tags: contexts, ...(visibility === "group" ? { group_id: groupId } : {}) }),
    onSuccess: async () => { setContent(""); setContexts([]); setGroupId(""); await queryClient.invalidateQueries({ queryKey: ["social"] }); },
  });
  const posts = (feedQuery.data?.pages || []).flatMap((page) => page.posts || []);
  const lastPage = feedQuery.data?.pages?.[feedQuery.data.pages.length - 1];
  const summary = summaryQuery.data || {};

  return (
    <div dir="rtl" className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-primary to-primary-container p-6 text-white shadow-lg sm:p-8">
        <div className="relative"><span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">رشد جمعی</span><h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">جریان اجتماعی</h1><p className="mt-2 text-sm leading-7 text-white/80">قدم‌های مثبتت را به اشتراک بگذار و از مسیر دوستانت الهام بگیر.</p>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{[["پست‌های امروز", summary.posts_today], ["انرژی فرستاده‌شده", summary.energy_sent_today], ["دوستان", summary.friends_count], ["گروه‌ها", summary.groups_count]].map(([label, value]) => <div key={label} className="rounded-xl bg-white/10 p-3"><p className="text-[10px] text-white/70">{label}</p><p className="mt-1 text-lg font-extrabold">{n(value)}</p></div>)}</div>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-3"><span className="material-symbols-outlined rounded-xl bg-primary-fixed p-3 text-xl text-primary">edit_note</span><div><h2 className="text-sm font-extrabold text-on-surface">اشتراک‌گذاری پیشرفت</h2><p className="mt-1 text-[11px] text-on-surface-variant">یک قدم از مسیر امروزت را با دیگران به اشتراک بگذار.</p></div></div>
        <form onSubmit={(event) => { event.preventDefault(); if (content.trim()) createMutation.mutate(); }} className="space-y-3">
          <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={4} maxLength={1000} placeholder="امروز چه پیشرفتی داشتی؟" className="w-full resize-y rounded-xl bg-surface-container-low p-4 text-sm leading-7 outline-none focus:ring-2 focus:ring-primary/20" />
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] text-outline">{n(content.length)} از ۱۰۰۰ نویسه</span><label className="flex items-center gap-2 text-xs text-on-surface-variant">مخاطب<select value={visibility} onChange={(event) => setVisibility(event.target.value)} className="rounded-lg bg-surface-container px-2 py-2 text-xs font-bold"><option value="friends">دوستان</option><option value="private">فقط خودم</option><option value="public">عمومی</option><option value="group">یک گروه مشخص</option></select></label></div>
          {visibility === "group" && <label className="block space-y-2"><span className="text-xs font-bold text-on-surface-variant">گروه مقصد</span><select value={groupId} onChange={(event) => setGroupId(event.target.value)} className="w-full rounded-xl bg-surface-container-low px-3 py-3 text-xs outline-none"><option value="">انتخاب گروه...</option>{(groupsQuery.data?.groups || []).filter((group) => group.is_member && group.membership_status === "active").map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select>{groupsQuery.isLoading && <span className="text-[10px] text-outline">در حال دریافت گروه‌ها...</span>}{groupsQuery.isError && <span className="text-[10px] text-error">دریافت گروه‌ها ناموفق بود.</span>}</label>}
          <div className="flex flex-wrap gap-2">{CONTEXTS.map(([id, label]) => <button key={id} type="button" onClick={() => setContexts((value) => value.includes(id) ? value.filter((item) => item !== id) : [...value, id])} className={`rounded-lg px-3 py-2 text-[11px] font-semibold ${contexts.includes(id) ? "bg-primary-fixed text-primary" : "bg-surface-container-low text-on-surface-variant"}`}>#{label}</button>)}</div>
          {createMutation.isError && <p className="text-xs text-error">{errorText(createMutation.error)}</p>}
          <div className="flex justify-end"><button type="submit" disabled={!content.trim() || createMutation.isPending || (visibility === "group" && !groupId)} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-bold text-white disabled:opacity-40">{createMutation.isPending ? "در حال انتشار..." : "انتشار پست"}<span className="material-symbols-outlined text-base">send</span></button></div>
        </form>
      </section>

      <nav className="flex flex-wrap gap-2 rounded-2xl bg-white p-3 shadow-sm">{FILTERS.map(([id, label, icon]) => <button key={id} type="button" onClick={() => setFilter(id)} className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold ${filter === id ? "bg-primary text-white" : "bg-surface-container-low text-on-surface-variant"}`}><span className="material-symbols-outlined text-base">{icon}</span>{label}</button>)}</nav>

      {feedQuery.isLoading ? <div className="rounded-2xl bg-white p-10 text-center text-sm text-on-surface-variant">در حال دریافت جریان اجتماعی...</div> : null}
      {feedQuery.isError ? <div className="rounded-2xl bg-error-container/40 p-5 text-xs text-on-error-container">{errorText(feedQuery.error)} <button onClick={() => feedQuery.refetch()} className="font-bold underline">تلاش دوباره</button></div> : null}
      {!feedQuery.isLoading && !feedQuery.isError && posts.length === 0 ? <div className="rounded-2xl border border-dashed border-outline-variant bg-white p-10 text-center"><span className="material-symbols-outlined text-4xl text-outline">dynamic_feed</span><h3 className="mt-3 text-sm font-bold text-on-surface">هنوز پستی برای نمایش وجود ندارد</h3><p className="mt-2 text-xs text-on-surface-variant">با انتشار اولین قدم مثبت، جریان اجتماعی را شروع کن.</p></div> : null}
      <section className="space-y-4">{posts.map((post) => <PostCard key={post.id} post={post} queryClient={queryClient} />)}</section>
      {lastPage?.next_page && <button type="button" onClick={() => feedQuery.fetchNextPage()} disabled={feedQuery.isFetchingNextPage} className="w-full rounded-xl bg-white py-3 text-xs font-bold text-primary shadow-sm disabled:opacity-40">{feedQuery.isFetchingNextPage ? "در حال دریافت..." : "نمایش پست‌های بیشتر"}</button>}
    </div>
  );
}
