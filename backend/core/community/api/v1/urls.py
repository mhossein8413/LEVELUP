from django.urls import path

from .views import (
    CommunityOverviewView,
    FriendDetailView,
    FriendListView,
    FriendRequestActionView,
    FriendRequestListCreateView,
    GroupDetailView,
    GroupExploreView,
    GroupInvitationActionView,
    GroupInvitationCreateView,
    GroupInvitationListView,
    GroupJoinRequestActionView,
    GroupJoinRequestListView,
    GroupJoinView,
    GroupLeaveView,
    GroupListCreateView,
    GroupMemberListView,
    PresenceHeartbeatView,
    UserSearchView,
)


urlpatterns = [
    path("overview/", CommunityOverviewView.as_view(), name="community-overview"),
    path("presence/heartbeat/", PresenceHeartbeatView.as_view(), name="presence-heartbeat"),
    path("friends/", FriendListView.as_view(), name="friend-list"),
    path("friends/<uuid:friend_id>/", FriendDetailView.as_view(), name="friend-detail"),
    path("users/search/", UserSearchView.as_view(), name="user-search"),
    path("friend-requests/", FriendRequestListCreateView.as_view(), name="friend-request-list-create"),
    path("friend-requests/<uuid:request_id>/<str:action>/", FriendRequestActionView.as_view(), name="friend-request-action"),
    path("groups/", GroupListCreateView.as_view(), name="group-list-create"),
    path("groups/explore/", GroupExploreView.as_view(), name="group-explore"),
    path("groups/<uuid:group_id>/", GroupDetailView.as_view(), name="group-detail"),
    path("groups/<uuid:group_id>/join/", GroupJoinView.as_view(), name="group-join"),
    path("groups/<uuid:group_id>/leave/", GroupLeaveView.as_view(), name="group-leave"),
    path("groups/<uuid:group_id>/members/", GroupMemberListView.as_view(), name="group-members"),
    path("groups/<uuid:group_id>/invitations/", GroupInvitationCreateView.as_view(), name="group-invitation-create"),
    path("groups/<uuid:group_id>/join-requests/", GroupJoinRequestListView.as_view(), name="group-join-request-list"),
    path("groups/<uuid:group_id>/join-requests/<uuid:membership_id>/<str:action>/", GroupJoinRequestActionView.as_view(), name="group-join-request-action"),
    path("group-invitations/", GroupInvitationListView.as_view(), name="group-invitation-list"),
    path("group-invitations/<uuid:membership_id>/<str:action>/", GroupInvitationActionView.as_view(), name="group-invitation-action"),
]
