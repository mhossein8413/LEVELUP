import { useQuery } from "@tanstack/react-query";

import gamificationService from "../../../services/gamificationService";

export const GAMIFICATION_SUMMARY_QUERY_KEY = [
  "gamification",
  "summary",
];

export const XP_TRANSACTIONS_QUERY_KEY = [
  "gamification",
  "transactions",
];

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