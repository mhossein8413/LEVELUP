from django.urls import path

from .views import ActivityRecordCreateView


urlpatterns = [
    path(
        "activities/",
        ActivityRecordCreateView.as_view(),
        name="activity-create",
    ),
]