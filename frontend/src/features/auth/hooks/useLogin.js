
import { useMutation } from "@tanstack/react-query";

import authService from "../../../services/authService";
import { useAuthStore } from "../../../stores/authStore";

export function useLogin() {
  const setSession = useAuthStore((state) => state.setSession);

  return useMutation({
    mutationFn: async ({
      identifier,
      password,
      rememberMe,
    }) => {
      const data = await authService.login(identifier, password);

      if (
        !data?.success ||
        !data?.user ||
        !data?.tokens?.access ||
        !data?.tokens?.refresh
      ) {
        throw new Error(
          data?.message || "پاسخ ورود از سرور معتبر نیست."
        );
      }

      return {
        ...data,
        rememberMe,
      };
    },

    onSuccess: (data) => {
      setSession({
        user: data.user,
        tokens: data.tokens,
        rememberMe: data.rememberMe,
      });
    },
  });
}
