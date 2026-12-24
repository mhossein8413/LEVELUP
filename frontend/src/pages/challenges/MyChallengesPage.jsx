import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ChallengeCard from "../../features/challenges/components/ChallengeCard";
import challengeService from "../../services/challengeService";

const FILTERS = [
  { id: "all", label: "همه" },
  { id: "active", label: "در حال اجرا" },
  { id: "open", label: "در انتظار شروع" },
  { id: "completed", label: "تکمیل‌شده" },
  { id: "draft", label: "پیش‌نویس" },
];

function StatePanel({ children, error, onRetry }) {
  return (
    <div className={`rounded-2xl p-8 text-center ${error ? "bg-error-container/40 text-on-error-container" : "border border-dashed border-outline-variant bg-white text-on-surface-variant"}`}>
      <p className="text-sm leading-7">{children}</p>
      {onRetry && <button type="button" onClick={onRetry} className="mt-3 text-xs font-bold underline">تلاش دوباره</button>}
    </div>
  );
}

export default function MyChallengesPage() {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState("all");
  const query = useQuery({
    queryKey: ["challenges", "mine", activeFilter],
    queryFn: () => challengeService.getMine({ status: activeFilter, page: 1, page_size: 50 }),
    staleTime: 20_000,
  });

  const challenges = query.data?.challenges || [];
  const summary = useMemo(() => ({
    total: query.data?.count ?? challenges.length,
    active: challenges.filter((item) => item.status === "active").length,
    completed: challenges.filter((item) => item.status === "completed").length,
  }), [query.data, challenges]);

  const openDetails = (challenge) => navigate(`/challenges/${challenge.id}`, { state: { challenge, from: "/challenges" } });

  return (
    <div dir="rtl" className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold text-secondary">مرکز عملیات و ممارست</p>
          <h1 className="text-2xl font-extrabold text-on-surface sm:text-3xl">چالش‌های من</h1>
          <p className="mt-2 text-sm leading-7 text-on-surface-variant">چالش‌هایی که ساخته‌ای یا در آن‌ها شرکت کرده‌ای.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/challenges/explore" className="rounded-xl bg-surface-container px-4 py-3 text-sm font-bold text-primary">کاوش چالش‌ها</Link>
          <Link to="/challenges/create" className="rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white">ایجاد چالش</Link>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ["فهرست دریافت‌شده", summary.total, "flag"],
          ["در حال اجرا", summary.active, "timelapse"],
          ["تکمیل‌شده", summary.completed, "task_alt"],
        ].map(([label, value, icon]) => (
          <div key={label} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <span className="material-symbols-outlined rounded-xl bg-primary-fixed p-3 text-xl text-primary">{icon}</span>
            <div><p className="text-xs text-on-surface-variant">{label}</p><p className="mt-1 text-xl font-extrabold text-on-surface">{Number(value || 0).toLocaleString("fa-IR")}</p></div>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => (
            <button key={filter.id} type="button" onClick={() => setActiveFilter(filter.id)} className={`rounded-xl px-4 py-2.5 text-xs font-bold transition ${activeFilter === filter.id ? "bg-primary text-white" : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container"}`}>
              {filter.label}
            </button>
          ))}
        </div>
      </section>

      {query.isLoading ? <StatePanel>در حال دریافت چالش‌های شما...</StatePanel> : null}
      {query.isError ? <StatePanel error onRetry={() => query.refetch()}>{query.error?.response?.data?.message || query.error?.message || "دریافت چالش‌ها ناموفق بود."}</StatePanel> : null}
      {!query.isLoading && !query.isError && challenges.length === 0 ? (
        <StatePanel>در این فیلتر چالشی وجود ندارد. از بخش کاوش می‌توانی به چالش‌های عمومی بپیوندی.</StatePanel>
      ) : null}
      {challenges.length > 0 && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {challenges.map((challenge) => <ChallengeCard key={challenge.id} challenge={challenge} onViewDetails={openDetails} />)}
        </div>
      )}
    </div>
  );
}
