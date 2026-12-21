"""Synchronous event helpers shared by REST services and Channels consumers."""

import logging
from uuid import UUID

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

logger = logging.getLogger(__name__)


def group_chat_channel_name(group_id):
    """Return a Channels-safe room name for a community group UUID."""
    return f"community_chat_{UUID(str(group_id)).hex}"


def publish_group_chat_event(group_id, payload):
    """Publish an event without allowing transport failures to undo a DB write."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        logger.warning("No channel layer configured; group chat event was not published.")
        return False

    try:
        async_to_sync(channel_layer.group_send)(
            group_chat_channel_name(group_id),
            {
                "type": "group_chat_event",
                "payload": payload,
            },
        )
        return True
    except Exception:
        logger.exception("Failed to publish community group chat event.")
        return False


def challenge_chat_channel_name(challenge_id):
    """Return a Channels-safe room name for a challenge UUID."""
    return f"challenge_chat_{UUID(str(challenge_id)).hex}"


def publish_challenge_chat_event(challenge_id, payload):
    """Publish challenge chat events without rolling back committed DB writes."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        logger.warning("No channel layer configured; challenge chat event was not published.")
        return False

    try:
        async_to_sync(channel_layer.group_send)(
            challenge_chat_channel_name(challenge_id),
            {
                "type": "challenge_chat_event",
                "payload": payload,
            },
        )
        return True
    except Exception:
        logger.exception("Failed to publish challenge chat event.")
        return False
