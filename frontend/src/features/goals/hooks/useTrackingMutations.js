import { useMutation, useQueryClient } from "@tanstack/react-query";

import trackingService from "../../../services/trackingService";


export function useTrackingMutations() {
  const queryClient = useQueryClient();

  const createActivity = useMutation({
    mutationFn: (payload) =>
      trackingService.createActivityRecord(payload),

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["goals"],
        }),

        queryClient.invalidateQueries({
          queryKey: ["dashboard"],
        }),
      ]);
    },
  });

  return {
    createActivity,
  };
}