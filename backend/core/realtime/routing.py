from django.urls import path

from .consumers import (
    ChallengeChatConsumer,
    CommunityGroupChatConsumer,
    RealtimeHealthConsumer,
)

websocket_urlpatterns = [
    path(
        "ws/realtime/health/",
        RealtimeHealthConsumer.as_asgi(),
        name="realtime-health",
    ),
    path(
        "ws/community/groups/<uuid:group_id>/chat/",
        CommunityGroupChatConsumer.as_asgi(),
        name="community-group-chat",
    ),
    path(
        "ws/challenges/<uuid:challenge_id>/chat/",
        ChallengeChatConsumer.as_asgi(),
        name="challenge-chat",
    ),
]
