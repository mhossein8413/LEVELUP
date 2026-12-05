
import { useEffect } from "react";

import { useAuthStore } from "../../stores/authStore";
import authService from "../../services/authService";

let bootstrapPromise = null;

function AuthBootstrap({ children }) {
  const isInitialized = useAuthStore(
    (state) => state.isInitialized
  );

  useEffect(() => {
    let cancelled = false;

    const initializeAuth = async () => {
      const store = useAuthStore.getState();
      const refreshToken = store.refreshToken;

      // No previous session
      if (!refreshToken) {
        store.setInitialized(true);
        return;
      }

      try {
        // Prevent duplicate bootstrap requests
        if (!bootstrapPromise) {
          bootstrapPromise = authService
            .refresh(refreshToken)
            .finally(() => {
              bootstrapPromise = null;
            });
        }

        const data = await bootstrapPromise;

        if (
          !data?.success ||
          !data?.user ||
          !data?.tokens?.access ||
          !data?.tokens?.refresh
        ) {
          throw new Error("نشست کاربری معتبر نیست.");
        }

        if (cancelled) return;

        useAuthStore.getState().setSession({
          user: data.user,
          tokens: data.tokens,
        });

      } catch {
        if (!cancelled) {
          useAuthStore.getState().clearAuth();
        }
      } finally {
        if (!cancelled) {
          useAuthStore.getState().setInitialized(true);
        }
      }
    };

    initializeAuth();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!isInitialized) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-surface"
        role="status"
      >
        <div className="flex flex-col items-center gap-4">
          <span className="material-symbols-outlined animate-spin text-4xl text-primary">
            progress_activity
          </span>

          <p className="text-sm text-on-surface-variant">
            در حال بررسی وضعیت حساب کاربری...
          </p>
        </div>
      </div>
    );
  }

  return children;
}

export default AuthBootstrap;
