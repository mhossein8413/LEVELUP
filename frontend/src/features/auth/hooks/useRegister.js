
import { useMutation } from "@tanstack/react-query";

import authService from "../../../services/authService";
import { useAuthStore } from "../../../stores/authStore";

export function useRegister() {
  const setSession = useAuthStore((state) => state.setSession);

  return useMutation({
    mutationFn: async (userData) => {
      const data = await authService.register(userData);

      if (
        !data?.success ||
        !data?.user ||
        !data?.tokens?.access ||
        !data?.tokens?.refresh
      ) {
        throw new Error(
          data?.message || "ثبت‌نام با موفقیت انجام نشد."
        );
      }

      return data;
    },

    onSuccess: (data) => {
      // Automatically authenticate the user after registration
      setSession({
        user: data.user,
        tokens: data.tokens,
      });
    },
  });
}
