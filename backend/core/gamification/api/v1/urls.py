from django.urls import path

from .views import (
    GamificationSummaryView,
    XPTransactionHistoryView,
    GlobalLeaderboardView,
)
from .streak_rescue_views import StreakRescueView, StreakRescueActionView


urlpatterns = [
    path(
        "summary/",
        GamificationSummaryView.as_view(),
        name="gamification-summary",
    ),
    path(
        "transactions/",
        XPTransactionHistoryView.as_view(),
        name="xp-transaction-history",
    ),
    path(
        "leaderboard/",
        GlobalLeaderboardView.as_view(),
        name="global-leaderboard",
    ),
    path(
        "streak-rescue/",
        StreakRescueView.as_view(),
        name="streak-rescue",
    ),
    path(
        "streak-rescue/<uuid:rescue_id>/<str:action>/",
        StreakRescueActionView.as_view(),
        name="streak-rescue-action",
    ),
]
