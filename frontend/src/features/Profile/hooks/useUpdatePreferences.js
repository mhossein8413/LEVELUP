
import {
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import preferencesService from "../../../services/preferencesService";

import {
  PREFERENCES_QUERY_KEY,
} from "./usePreferences";

export function useUpdatePreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (preferencesData) => {

      if (
        !preferencesData ||
        typeof preferencesData !== "object" ||
        Object.keys(preferencesData).length === 0
      ) {
        throw new Error(
          "حداقل یک تنظیم برای به‌روزرسانی ارسال کنید."
        );
      }

      const data =
        await preferencesService.updatePreferences(
          preferencesData
        );

      if (!data?.success || !data?.preferences) {
        throw new Error(
          data?.message || "به‌روزرسانی تنظیمات ناموفق بود."
        );
      }

      return data;
    },

    onSuccess: (data) => {
      queryClient.setQueryData(
        PREFERENCES_QUERY_KEY,
        data.preferences
      );
    },
  });
}
