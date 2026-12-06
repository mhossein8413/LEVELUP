
import { useQuery } from "@tanstack/react-query";

import interestsService from "../../../services/interestsService";

export const CATEGORIES_QUERY_KEY = [
  "accounts",
  "activity-categories",
];

export function useCategories() {
  return useQuery({
    queryKey: CATEGORIES_QUERY_KEY,

    queryFn: async () => {
      const data = await interestsService.getCategories();

      if (!data?.success || !Array.isArray(data.categories)) {
        throw new Error(
          data?.message || "دریافت دسته‌بندی‌ها ناموفق بود."
        );
      }

      return data.categories;
    },

    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
