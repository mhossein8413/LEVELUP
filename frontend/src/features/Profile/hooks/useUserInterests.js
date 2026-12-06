import { useQuery } from "@tanstack/react-query";
import interestsService from "../../../services/interestsService";

export const USER_INTERESTS_QUERY_KEY = ["accounts", "interests"];

export function useUserInterests() {
  return useQuery({
    queryKey: USER_INTERESTS_QUERY_KEY,

    queryFn: async () => {
      const data = await interestsService.getUserInterests();

      if (!data?.success || !Array.isArray(data.interests)) {
        throw new Error(
          data?.message || "دریافت علاقه‌مندی‌های کاربر با خطا مواجه شد."
        );
      }

      return data.interests;
    },

    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}