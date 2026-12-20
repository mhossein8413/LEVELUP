from django.urls import path

from .views import (
    ChallengeListCreateAPIView,
    MyChallengeListAPIView,
    ChallengeDetailAPIView,
    ChallengeJoinAPIView,
    ChallengeLeaveAPIView,
    ChallengeLeaderboardAPIView
)


urlpatterns = [

    # Explore and create challenges
    path(
        "challenges/",
        ChallengeListCreateAPIView.as_view(),
        name="challenge-list-create",
    ),

    # Current user's challenges
    path(
        "challenges/my/",
        MyChallengeListAPIView.as_view(),
        name="my-challenges",
    ),

    # Join a challenge
    path(
        "challenges/<uuid:challenge_id>/join/",
        ChallengeJoinAPIView.as_view(),
        name="challenge-join",
    ),

    # Leave a challenge
    path(
        "challenges/<uuid:challenge_id>/leave/",
        ChallengeLeaveAPIView.as_view(),
        name="challenge-leave",
    ),

    # Challenge details
    path(
        "challenges/<uuid:challenge_id>/",
        ChallengeDetailAPIView.as_view(),
        name="challenge-detail",
    ),

    path(
    "challenges/<uuid:challenge_id>/leaderboard/",
    ChallengeLeaderboardAPIView.as_view(),
    name="challenge-leaderboard",
    ),
]