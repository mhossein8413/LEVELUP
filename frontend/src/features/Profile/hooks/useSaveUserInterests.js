import { useMutation, useQueryClient } from "@tanstack/react-query";
import interestsService from "../../../services/interestsService";
import { USER_INTERESTS_QUERY_KEY } from "./useUserInterests";

export function useSaveUserInterests() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (categoryIds) => {
      if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
        throw new Error("حداقل یک علاقه‌مندی را انتخاب کنید.");
      }

      const data = await interestsService.saveUserInterests(categoryIds);

      if (!data?.success || !Array.isArray(data.interests)) {
        throw new Error(
          data?.message || "ذخیره علاقه‌مندی‌ها با خطا مواجه شد."
        );
      }

      return data.interests;
    },

    onSuccess: (interests) => {
      queryClient.setQueryData(USER_INTERESTS_QUERY_KEY, interests);
    },
  });
}