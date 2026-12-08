
import { useMutation, useQueryClient } from "@tanstack/react-query";

import activityService from "../../../services/activityService";
import { DASHBOARD_QUERY_KEY } from "./useDashboard";

export function useCreateActivity() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: activityService.createActivity,

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: DASHBOARD_QUERY_KEY,
      });
    },
  });
}
