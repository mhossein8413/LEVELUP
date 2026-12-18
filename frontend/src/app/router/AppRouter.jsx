
import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import ProtectedRoute from "./ProtectedRoute";
import GuestRoute from "./GuestRoute";

import LoginPage from "../../pages/auth/LoginPage";
import RegisterPage from "../../pages/auth/RegisterPage";

import DashboardPage from "../../pages/dashboard/DashboardPage";
import GoalsPage from "../../pages/goals/GoalsPage";
import ProfilePage from "../../pages/profile/ProfilePage";

import MyChallengesPage from "../../pages/challenges/MyChallengesPage";
import CreateChallengePage from "../../pages/challenges/CreateChallengePage";
import ChallengeDetailsPage from "../../pages/challenges/ChallengeDetailsPage";

import MainLayout from "../../layouts/MainLayout";


function AppRouter() {
  return (
    <Routes>

      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>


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
            path="/challenges"
            element={<MyChallengesPage />}
          />

          <Route
            path="/challenges/create"
            element={<CreateChallengePage />}
          />

          <Route
            path="/challenges/:challengeId"
            element={<ChallengeDetailsPage />}
          />

          <Route
            path="/profile"
            element={<ProfilePage />}
          />

        </Route>

      </Route>


      <Route
        path="/"
        element={<Navigate to="/dashboard" replace />}
      />

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />

    </Routes>
  );
}

export default AppRouter;
