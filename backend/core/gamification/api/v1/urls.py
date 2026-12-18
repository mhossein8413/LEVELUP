from django.urls import path

from .views import (
    GamificationSummaryView,
    XPTransactionHistoryView,
)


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
]