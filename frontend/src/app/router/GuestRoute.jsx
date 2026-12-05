
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../../stores/authStore";

function GuestRoute() {
  const isAuthenticated = useAuthStore(
    (state) => state.isAuthenticated
  );

  const isInitialized = useAuthStore(
    (state) => state.isInitialized
  );

  const location = useLocation();

  // Wait until authentication status is verified
  if (!isInitialized) {
    return null;
  }

  // Authenticated users cannot access guest pages
  if (isAuthenticated) {
    const requestedPath = location.state?.from?.pathname;

    const destination =
      requestedPath && requestedPath !== "/login"
        ? requestedPath
        : "/dashboard";

    return <Navigate to={destination} replace />;
  }

  return <Outlet />;
}

export default GuestRoute;
