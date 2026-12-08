
import { useQuery } from "@tanstack/react-query";

import dashboardService from "../../../services/dashboardService";

export const DASHBOARD_QUERY_KEY = ["dashboard"];

export function useDashboard() {
  return useQuery({
    queryKey: DASHBOARD_QUERY_KEY,

    queryFn: async () => {
      const data = await dashboardService.getDashboard();

      if (!data?.success || !data?.dashboard) {
        throw new Error(
          data?.message || "دریافت اطلاعات داشبورد ناموفق بود."
        );
      }

      return data.dashboard;
    },

    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: true,
  });
}
