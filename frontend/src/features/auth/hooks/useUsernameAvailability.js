
import { useQuery } from "@tanstack/react-query";

import authService from "../../../services/authService";
import useDebounce from "./useDebounce";

const USERNAME_REGEX = /^[A-Za-z0-9_.-]{3,50}$/;

export function useUsernameAvailability(username) {
  const debouncedUsername = useDebounce(username, 500);

  const isFormatValid = USERNAME_REGEX.test(username);

  const isDebouncing =
    isFormatValid && username !== debouncedUsername;

  const usernameQuery = useQuery({
    queryKey: [
      "auth",
      "username-availability",
      debouncedUsername,
    ],

    queryFn: async () => {
      const data =
        await authService.checkUsernameAvailability(
          debouncedUsername
        );

      if (
        !data?.success ||
        typeof data.available !== "boolean"
      ) {
        throw new Error(
          data?.message || "بررسی نام کاربری ناموفق بود."
        );
      }

      return data;
    },

    enabled:
      isFormatValid &&
      debouncedUsername.length > 0,

    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,

    retry: false,
    refetchOnWindowFocus: false,
  });

  const isChecking =
    isDebouncing ||
    (
      isFormatValid &&
      username === debouncedUsername &&
      usernameQuery.isFetching
    );

  const isAvailable =
    isFormatValid &&
    !isChecking &&
    !usernameQuery.isError &&
    usernameQuery.data?.available === true;

  const isTaken =
    isFormatValid &&
    !isChecking &&
    !usernameQuery.isError &&
    usernameQuery.data?.available === false;

  return {
    isFormatValid,
    isChecking,
    isAvailable,
    isTaken,
    isError: usernameQuery.isError,
    error: usernameQuery.error,
    message: usernameQuery.data?.message,
    refetch: usernameQuery.refetch,
  };
}
