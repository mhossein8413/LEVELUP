
import { useQuery } from "@tanstack/react-query";

import profileService from "../../../services/profileService";

export const PROFILE_QUERY_KEY = ["accounts", "profile"];

export function useProfile() {
  return useQuery({
    queryKey: PROFILE_QUERY_KEY,

    queryFn: async () => {
      const data = await profileService.getProfile();

      if (!data?.success || !data?.user) {
        throw new Error(
          data?.message || "دریافت اطلاعات پروفایل ناموفق بود."
        );
      }

      return data;
    },

    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
