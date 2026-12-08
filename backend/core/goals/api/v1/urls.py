from django.urls import path
from . import views

urlpatterns = [
    path("activity-types/",views.ActivityTypeListView.as_view(),name="activity-type-list",),
    path("habits/",views.HabitListCreateView.as_view(),name="habit-list-create",),
]