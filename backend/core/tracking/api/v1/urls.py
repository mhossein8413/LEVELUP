from django.urls import path

from .focus_views import (
    FocusSessionActionView,
    FocusSessionListCreateView,
)
from .views import ActivityRecordCreateView


urlpatterns = [
    path(
        "activities/",
        ActivityRecordCreateView.as_view(),
        name="activity-create",
    ),
    path(
        "focus/sessions/",
        FocusSessionListCreateView.as_view(),
        name="focus-session-list-create",
    ),
    path(
        "focus/sessions/<uuid:session_id>/<str:action>/",
        FocusSessionActionView.as_view(),
        name="focus-session-action",
    ),
]
