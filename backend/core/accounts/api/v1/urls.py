from django.urls import path

from .views import (
    LoginView,
    RefreshView,
    RegisterView,
    ChangePasswordView,
    ProfileView,
    PreferencesView,
    MeView,
    UserInterestsView,
    UsernameAvailabilityView,
    ActivityCategoriesView,
)
from .realtime import WebSocketTicketAPIView


app_name = "accounts"

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", LoginView.as_view(), name="login"),
    path("refresh/", RefreshView.as_view(), name="refresh"),
    path("realtime-ticket/", WebSocketTicketAPIView.as_view(), name="realtime-ticket"),
    path("change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("profile/", ProfileView.as_view(), name="profile"),
    path("preferences/", PreferencesView.as_view(), name="preferences"),
    path("me/", MeView.as_view()),
    path("interests/", UserInterestsView.as_view(), name="interests"),
    path(
        "categories/",
        ActivityCategoriesView.as_view(),
        name="categories",
    ),
    path(
        "username-availability/",
        UsernameAvailabilityView.as_view(),
        name="username-availability",
    ),
]