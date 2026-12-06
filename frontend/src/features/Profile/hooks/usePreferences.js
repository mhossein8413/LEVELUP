
import { useQuery } from "@tanstack/react-query";

import preferencesService from "../../../services/preferencesService";

export const PREFERENCES_QUERY_KEY = [
  "accounts",
  "preferences",
];

export function usePreferences() {
  return useQuery({
    queryKey: PREFERENCES_QUERY_KEY,

    queryFn: async () => {
      const data = await preferencesService.getPreferences();

      if (
        !data?.success ||
        !data?.preferences
      ) {
        throw new Error(
          data?.message || "دریافت تنظیمات کاربر ناموفق بود."
        );
      }

      return data.preferences;
    },

    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
