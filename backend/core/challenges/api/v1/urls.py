from django.urls import path

from .views import (
    ChallengeListCreateAPIView,
    MyChallengeListAPIView,
    ChallengeDetailAPIView,
    ChallengeJoinAPIView,
    ChallengeLeaveAPIView,
    ChallengeLeaderboardAPIView,
    ChallengeMessageListCreateAPIView,
    ChallengeMessageDetailAPIView,
)


urlpatterns = [
    path(
        "challenges/",
        ChallengeListCreateAPIView.as_view(),
        name="challenge-list-create",
    ),
    path(
        "challenges/my/",
        MyChallengeListAPIView.as_view(),
        name="my-challenges",
    ),
    path(
        "challenges/<uuid:challenge_id>/join/",
        ChallengeJoinAPIView.as_view(),
        name="challenge-join",
    ),
    path(
        "challenges/<uuid:challenge_id>/leave/",
        ChallengeLeaveAPIView.as_view(),
        name="challenge-leave",
    ),
    path(
        "challenges/<uuid:challenge_id>/messages/",
        ChallengeMessageListCreateAPIView.as_view(),
        name="challenge-message-list-create",
    ),
    path(
        "challenges/<uuid:challenge_id>/messages/<uuid:message_id>/",
        ChallengeMessageDetailAPIView.as_view(),
        name="challenge-message-detail",
    ),
    path(
        "challenges/<uuid:challenge_id>/leaderboard/",
        ChallengeLeaderboardAPIView.as_view(),
        name="challenge-leaderboard",
    ),
    path(
        "challenges/<uuid:challenge_id>/",
        ChallengeDetailAPIView.as_view(),
        name="challenge-detail",
    ),
]
