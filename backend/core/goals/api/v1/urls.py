from django.urls import path
from . import views

urlpatterns = [
    path("activity-types/",views.ActivityTypeListView.as_view(),name="activity-type-list",),
    path("habits/",views.HabitListCreateView.as_view(),name="habit-list-create",),
    path("habits/<uuid:habit_id>/",views.HabitDetailView.as_view(),name="habit-detail",),
    path("habits/<uuid:habit_id>/goals/",views.HabitGoalsUpdateView.as_view(),name="habit-goals-update",),
    path("habits/<uuid:habit_id>/schedule/",views.HabitScheduleView.as_view(),name="habit-schedule",),
    path("habits/<uuid:habit_id>/reminders/",views.HabitReminderListCreateView.as_view(),name="habit-reminder-list-create",),
    path("habits/<uuid:habit_id>/reminders/<uuid:reminder_id>/",views.HabitReminderDetailView.as_view(),name="habit-reminder-detail",),
    path("habits/<uuid:habit_id>/activities/",views.HabitActivityHistoryView.as_view(),name="habit-activity-history",),
    path("habits/weekly-matrix/",views.WeeklyHabitMatrixView.as_view(),name="weekly-habit-matrix",),
    path("habits/monthly-heatmap/",views.MonthlyHabitHeatmapView.as_view(),name="monthly-habit-heatmap",),
]