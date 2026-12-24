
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
import ProfilePage from "../../pages/Profile/ProfilePage";

import MyChallengesPage from "../../pages/challenges/MyChallengesPage";
import ExploreChallengesPage from "../../pages/challenges/ExploreChallengesPage";
import CreateChallengePage from "../../pages/challenges/CreateChallengePage";
import ChallengeDetailsPage from "../../pages/challenges/ChallengeDetailsPage";
import LeaderboardPage from "../../pages/leaderboard/LeaderboardPage";
import FocusTimerPage from "../../pages/focus/FocusTimerPage";
import FriendsAndGroupsPage from "../../pages/friends/FriendsAndGroupsPage";
import GroupChatPage from "../../pages/friends/GroupChatPage";
import SocialFeedPage from "../../pages/social/SocialFeedPage";
import AchievementsPage from "../../pages/achievements/AchievementsPage";
import AnalyticsPage from "../../pages/analytics/AnalyticsPage";

import MainLayout from "../../layouts/MainLayout";


function AppRouter() {
  return (
    <Routes>

      {/* Public routes */}
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>


      {/* Protected routes */}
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

          {/* Challenges */}
          <Route
            path="/challenges"
            element={<MyChallengesPage />}
          />

          <Route
            path="/challenges/explore"
            element={<ExploreChallengesPage />}
          />

          <Route
            path="/challenges/create"
            element={<CreateChallengePage />}
          />

          <Route
            path="/challenges/:challengeId"
            element={<ChallengeDetailsPage />}
          />

          {/* Profile */}
          <Route
            path="/profile"
            element={<ProfilePage />}
          />

          <Route
          path="/leaderboard"
          element={<LeaderboardPage />}
          />
          <Route
          path="/focus-timer"
          element={<FocusTimerPage />}
          />

          <Route
          path="/friends-and-groups"
          element={<FriendsAndGroupsPage />}
          />

          <Route
            path="/groups/:groupId/chat"
            element={<GroupChatPage />}
          />

          <Route
          path="/social-feed"
          element={<SocialFeedPage />}
          />

          <Route
          path="/achievements"
          element={<AchievementsPage />}
         />

         <Route
        path="/analytics"
        element={<AnalyticsPage />}
        />

          

        </Route>

      </Route>


      {/* Default routes */}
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
