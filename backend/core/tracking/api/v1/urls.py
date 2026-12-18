from django.urls import path

from .views import (
    ActivityRecordCreateView,
    ActivityRecordVerificationView,
)


urlpatterns = [
    path(
        "activities/",
        ActivityRecordCreateView.as_view(),
        name="activity-create",
    ),

    path(
        "activities/<uuid:activity_id>/verification/",
        ActivityRecordVerificationView.as_view(),
        name="activity-verification",
    ),
]