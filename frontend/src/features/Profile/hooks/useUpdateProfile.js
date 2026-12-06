
import { useMutation, useQueryClient } from "@tanstack/react-query";

import profileService from "../../../services/profileService";
import { PROFILE_QUERY_KEY } from "./useProfile";

export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (profileData) => {
      const data = await profileService.updateProfile(
        profileData
      );

      if (!data?.success) {
        throw new Error(
          data?.message || "ویرایش پروفایل ناموفق بود."
        );
      }

      return data;
    },

    onSuccess: (data) => {
      // Update profile cache immediately
      queryClient.setQueryData(
        PROFILE_QUERY_KEY,
        (previousData) => {
          if (!previousData) return previousData;

          return {
            ...previousData,
            profile: data.profile,
          };
        }
      );
    },
  });
}