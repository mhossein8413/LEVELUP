
import { Outlet, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import Button from "../components/ui/Button";
import { useAuthStore } from "../stores/authStore";

function MainLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);

  const handleLogout = () => {
    clearAuth();
    queryClient.clear();

    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface">

      <header className="sticky top-0 z-40 border-b border-surface-highest bg-white/90 backdrop-blur-xl">

        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 md:px-8">

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
              <span className="material-symbols-outlined">
                bolt
              </span>
            </div>

            <div>
              <span className="block font-bold text-primary">
                لِول‌آپ
              </span>

              <span className="block text-xs text-outline">
                LEVEL UP
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">

            <div className="hidden text-left sm:block">
              <span className="block text-sm font-semibold text-on-surface">
                {user?.username || "کاربر"}
              </span>

              <span className="block text-xs text-outline">
                {user?.email}
              </span>
            </div>

            <Button
              variant="outline"
              onClick={handleLogout}
            >
              <span className="material-symbols-outlined text-lg">
                logout
              </span>

              خروج
            </Button>

          </div>
        </div>

      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <Outlet />
      </main>

    </div>
  );
}

export default MainLayout;
