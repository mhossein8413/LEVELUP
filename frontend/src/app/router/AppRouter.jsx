import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import ProtectedRoute from "./ProtectedRoute";
import GuestRoute from "./GuestRoute";

import LoginPage from "../../pages/auth/LoginPage";
import DashboardPage from "../../pages/dashboard/DashboardPage";

import MainLayout from "../../layouts/MainLayout";

import RegisterPage from "../../pages/auth/RegisterPage";

import ProfilePage from "../../pages/profile/ProfilePage";

import GoalsPage from "../../pages/goals/GoalsPage";

function AppRouter() {
  return (
    <Routes>

      {/* Public Routes */}
      <Route element={<GuestRoute />}>
        <Route
          path="/login"
          element={<LoginPage />}
        />

        <Route
          path="/register"
          element={<RegisterPage />}
        />
      </Route>

      {/* Protected Routes */}
      <Route element={<ProtectedRoute />}>

        <Route element={<MainLayout />}>

          <Route
            path="/dashboard"
            element={<DashboardPage />}
          />

          <Route
            path="/goals"
            element={<GoalsPage />}
          />

          <Route
            path="/profile"
            element={<ProfilePage />}
          />
        </Route>

      </Route>

      {/* Default Route */}
      <Route
        path="/"
        element={<Navigate to="/dashboard" replace />}
      />

      {/* Not Found */}
      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />

    </Routes>
  );
}

export default AppRouter;
