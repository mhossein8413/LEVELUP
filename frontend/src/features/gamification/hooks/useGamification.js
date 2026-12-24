import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import gamificationService from "../../../services/gamificationService";

export const GAMIFICATION_SUMMARY_QUERY_KEY = [
  "gamification",
  "summary",
];

export const XP_TRANSACTIONS_QUERY_KEY = [
  "gamification",
  "transactions",
];

export const STREAK_RESCUE_QUERY_KEY = ["gamification", "streak-rescue"];

function invalidateAfterRescue(queryClient) {
  queryClient.invalidateQueries({ queryKey: GAMIFICATION_SUMMARY_QUERY_KEY });
  queryClient.invalidateQueries({ queryKey: STREAK_RESCUE_QUERY_KEY });
  queryClient.invalidateQueries({ queryKey: ["goals"] });
  queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  queryClient.invalidateQueries({ queryKey: ["analytics"] });
}

export function useGamificationSummary() {
  return useQuery({
    queryKey: GAMIFICATION_SUMMARY_QUERY_KEY,

    queryFn: async () => {
      const data =
        await gamificationService.getGamificationSummary();

      if (!data?.success || !data?.gamification) {
        throw new Error(
          data?.message ||
            "دریافت اطلاعات گیمیفیکیشن ناموفق بود."
        );
      }

      return data.gamification;
    },

    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: true,
  });
}

export function useXpTransactions(limit = 20) {
  return useQuery({
    queryKey: [...XP_TRANSACTIONS_QUERY_KEY, limit],

    queryFn: async () => {
      const data =
        await gamificationService.getXpTransactions(limit);

      if (
        !data?.success ||
        !Array.isArray(data?.transactions)
      ) {
        throw new Error(
          data?.message ||
            "دریافت تاریخچه XP ناموفق بود."
        );
      }

      return data;
    },

    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: true,
  });
}

export function useStreakRescueState() {
  return useQuery({
    queryKey: STREAK_RESCUE_QUERY_KEY,
    queryFn: async () => {
      const data = await gamificationService.getStreakRescueState();
      if (!data?.success) {
        throw new Error(data?.message || "دریافت وضعیت نجات استمرار ناموفق بود.");
      }
      return data;
    },
    staleTime: 15 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: true,
  });
}

export function useStartStreakRescue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const current = await gamificationService.getStreakRescueState();
      if (!current?.success) {
        throw new Error(current?.message || "بررسی وضعیت نجات استمرار ناموفق بود.");
      }

      let rescue = current.rescue;
      if (!rescue) {
        const created = await gamificationService.createStreakRescueOffer();
        if (!created?.success || !created?.rescue) {
          throw new Error(created?.message || "ساخت مأموریت نجات ناموفق بود.");
        }
        rescue = created.rescue;
      }

      if (rescue.status === "offered") {
        const accepted = await gamificationService.acceptStreakRescue(rescue.id);
        if (!accepted?.success || !accepted?.rescue) {
          throw new Error(accepted?.message || "ساخت خودکار عادت نجات ناموفق بود.");
        }
        return accepted;
      }

      if (rescue.status === "accepted") {
        if (!rescue.mission?.auto_created_habit?.id) {
          const accepted = await gamificationService.acceptStreakRescue(rescue.id);
          if (!accepted?.success || !accepted?.rescue) {
            throw new Error(accepted?.message || "آماده‌سازی خودکار عادت نجات ناموفق بود.");
          }
          return accepted;
        }
        return { success: true, rescue };
      }

      throw new Error("این پیشنهاد دیگر قابل فعال‌سازی نیست.");
    },
    onSuccess: () => invalidateAfterRescue(queryClient),
  });
}

export function useCompleteStreakRescue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (rescueId) => {
      const data = await gamificationService.completeStreakRescue(rescueId);
      if (!data?.success) {
        throw new Error(data?.message || "ثبت خودکار مأموریت نجات ناموفق بود.");
      }
      return data;
    },
    onSuccess: () => invalidateAfterRescue(queryClient),
  });
}

export function useDismissStreakRescue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (rescueId) => {
      const data = await gamificationService.dismissStreakRescue(rescueId);
      if (!data?.success) {
        throw new Error(data?.message || "رد مأموریت نجات ناموفق بود.");
      }
      return data;
    },
    onSuccess: () => invalidateAfterRescue(queryClient),
  });
}
