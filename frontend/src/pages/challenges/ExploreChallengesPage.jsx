import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ChallengeCard from "../../features/challenges/components/ChallengeCard";
import { useActivityTypes } from "../../features/goals/hooks/useGoalsData";
import challengeService from "../../services/challengeService";

const DIFFICULTIES = [
  { value: "", label: "همه سطح‌ها" },
  { value: "easy", label: "آسان" },
  { value: "medium", label: "متوسط" },
  { value: "advanced", label: "پیشرفته" },
  { value: "challenging", label: "چالش‌برانگیز" },
];
const SORTS = [
  { value: "newest", label: "جدیدترین" },
  { value: "starts_soonest", label: "نزدیک‌ترین شروع" },
  { value: "most_participants", label: "بیشترین شرکت‌کننده" },
  { value: "reward_highest", label: "بیشترین پاداش" },
];

function ErrorPanel({ error, retry }) {
  return <div className="rounded-2xl bg-error-container/40 p-5 text-sm text-on-error-container">{error?.response?.data?.message || error?.message || "دریافت چالش‌ها ناموفق بود."}<button onClick={retry} className="mr-3 font-bold underline">تلاش دوباره</button></div>;
}

export default function ExploreChallengesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const typesQuery = useActivityTypes();
  const categories = useMemo(() => {
    const map = new Map();
    (typesQuery.data || []).forEach((item) => { if (item.category?.id) map.set(item.category.id, item.category); });
    return [...map.values()];
  }, [typesQuery.data]);
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [duration, setDuration] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["challenges", "explore", { search, difficulty, duration, categoryId, sort, page }],
    queryFn: () => challengeService.explore({ search: search.trim() || undefined, difficulty_level: difficulty || undefined, duration_days: duration || undefined, category_id: categoryId || undefined, sort, page, page_size: 12 }),
    staleTime: 15_000,
  });
  const joinMutation = useMutation({
    mutationFn: challengeService.join,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["challenges", "explore"] }),
        queryClient.invalidateQueries({ queryKey: ["challenges", "mine"] }),
      ]);
    },
  });
  const challenges = query.data?.challenges || [];

  const openDetails = (challenge) => navigate(`/challenges/${challenge.id}`, { state: { challenge, from: "/challenges/explore" } });

  return (
    <div dir="rtl" className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="mb-2 text-xs font-semibold text-secondary">پیدا کردن مسیر رشد</p><h1 className="text-2xl font-extrabold text-on-surface sm:text-3xl">کاوش چالش‌ها</h1><p className="mt-2 text-sm text-on-surface-variant">چالش‌های عمومی فعال را جست‌وجو کن و به آن‌ها بپیوند.</p></div>
        <Link to="/challenges/create" className="rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white">ساخت چالش جدید</Link>
      </section>

      <section className="grid grid-cols-1 gap-3 rounded-2xl bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-5">
        <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="جست‌وجوی عنوان یا توضیحات" maxLength={100} className="rounded-xl bg-surface-container-low px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary/20 xl:col-span-2" />
        <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }} className="rounded-xl bg-surface-container-low px-3 py-3 text-sm outline-none"><option value="">همه دسته‌ها</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
        <select value={difficulty} onChange={(e) => { setDifficulty(e.target.value); setPage(1); }} className="rounded-xl bg-surface-container-low px-3 py-3 text-sm outline-none">{DIFFICULTIES.map((item) => <option key={item.value || "all"} value={item.value}>{item.label}</option>)}</select>
        <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="rounded-xl bg-surface-container-low px-3 py-3 text-sm outline-none">{SORTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
        <select value={duration} onChange={(e) => { setDuration(e.target.value); setPage(1); }} className="rounded-xl bg-surface-container-low px-3 py-3 text-sm outline-none"><option value="">هر مدت</option><option value="7">۷ روز</option><option value="14">۱۴ روز</option><option value="21">۲۱ روز</option><option value="30">۳۰ روز</option></select>
      </section>

      {joinMutation.isError && <p className="rounded-xl bg-error-container/40 p-3 text-xs text-on-error-container">{joinMutation.error?.response?.data?.message || "عضویت در چالش انجام نشد."}</p>}
      {query.isLoading ? <div className="rounded-2xl bg-white p-10 text-center text-sm text-on-surface-variant">در حال دریافت چالش‌ها...</div> : null}
      {query.isError ? <ErrorPanel error={query.error} retry={() => query.refetch()} /> : null}
      {!query.isLoading && !query.isError && challenges.length === 0 ? <div className="rounded-2xl border border-dashed border-outline-variant bg-white p-10 text-center text-sm text-on-surface-variant">چالشی با این فیلترها پیدا نشد.</div> : null}
      {challenges.length > 0 && <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">{challenges.map((challenge) => (
        <div key={challenge.id} className="space-y-2">
          <ChallengeCard challenge={challenge} onViewDetails={openDetails} />
          {challenge.can_join && <button type="button" onClick={() => joinMutation.mutate(challenge.id)} disabled={joinMutation.isPending} className="w-full rounded-xl bg-secondary px-4 py-3 text-sm font-bold text-white disabled:opacity-50">پیوستن به چالش</button>}
          {challenge.is_joined && <div className="rounded-xl bg-secondary-container/35 px-4 py-2 text-center text-xs font-semibold text-on-secondary-container">عضو این چالش هستی</div>}
        </div>
      ))}</div>}
      <div className="flex items-center justify-center gap-3">
        <button type="button" disabled={!query.data?.previous_page} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-on-surface-variant shadow-sm disabled:opacity-40">صفحه قبل</button>
        <span className="text-xs text-on-surface-variant">صفحه {Number(query.data?.page || page).toLocaleString("fa-IR")} از {Number(query.data?.total_pages || 0).toLocaleString("fa-IR")}</span>
        <button type="button" disabled={!query.data?.next_page} onClick={() => setPage((value) => value + 1)} className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-on-surface-variant shadow-sm disabled:opacity-40">صفحه بعد</button>
      </div>
    </div>
  );
}
