"""Authenticated WebSocket consumers for LEVEL UP real-time features."""

import logging
from uuid import UUID

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from community.services import (
    assert_active_group_chat_member,
    create_group_message,
)
from challenges.services import (
    assert_active_challenge_chat_participant,
    create_challenge_message,
)
from realtime.events import (
    challenge_chat_channel_name,
    group_chat_channel_name,
)

logger = logging.getLogger(__name__)


class RealtimeHealthConsumer(AsyncJsonWebsocketConsumer):
    """Authenticated ping/pong endpoint used to smoke-test the stack."""

    async def connect(self):
        user = self.scope.get("user")
        protocols = self.scope.get("subprotocols", [])

        if not getattr(user, "is_authenticated", False):
            await self.close(code=4401)
            return

        if "levelup-chat-v1" not in protocols:
            await self.close(code=4406)
            return

        await self.accept(subprotocol="levelup-chat-v1")
        await self.send_json(
            {
                "type": "connection.ready",
                "user": {
                    "id": str(user.pk),
                    "username": user.username,
                },
            }
        )

    async def receive_json(self, content, **kwargs):
        if not isinstance(content, dict):
            await self.send_json(
                {"type": "error", "message": "ساختار پیام معتبر نیست."}
            )
            return

        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})
            return

        await self.send_json(
            {
                "type": "error",
                "message": "این مسیر فقط برای تست اتصال WebSocket است.",
            }
        )


class CommunityGroupChatConsumer(AsyncJsonWebsocketConsumer):
    """Live chat transport for active members of a community group."""

    async def connect(self):
        user = self.scope.get("user")
        protocols = self.scope.get("subprotocols", [])

        if not getattr(user, "is_authenticated", False):
            await self.close(code=4401)
            return

        if "levelup-chat-v1" not in protocols:
            await self.close(code=4406)
            return

        raw_group_id = self.scope.get("url_route", {}).get("kwargs", {}).get("group_id")
        try:
            self.group_id = str(UUID(str(raw_group_id)))
        except (TypeError, ValueError, AttributeError):
            await self.close(code=4400)
            return

        try:
            await self._assert_membership(user.pk, self.group_id)
        except LookupError:
            await self.close(code=4404)
            return
        except PermissionError:
            await self.close(code=4403)
            return
        except Exception:
            logger.exception("Failed to authorize community group WebSocket.")
            await self.close(code=1011)
            return

        self.user_id = str(user.pk)
        self.username = user.username
        self.room_group_name = group_chat_channel_name(self.group_id)

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept(subprotocol="levelup-chat-v1")
        await self.send_json(
            {
                "type": "connection.ready",
                "room": {
                    "kind": "community_group",
                    "group_id": self.group_id,
                },
                "user": {
                    "id": self.user_id,
                    "username": self.username,
                },
            }
        )

    async def disconnect(self, close_code):
        room_group_name = getattr(self, "room_group_name", None)
        if room_group_name:
            await self.channel_layer.group_discard(room_group_name, self.channel_name)

    @database_sync_to_async
    def _assert_membership(self, user_id, group_id):
        return assert_active_group_chat_member(user_id, group_id)

    @database_sync_to_async
    def _create_message(self, user_id, group_id, body):
        return create_group_message(user_id, group_id, body)

    async def receive_json(self, content, **kwargs):
        if not isinstance(content, dict):
            await self.send_json(
                {"type": "error", "code": "invalid_payload", "message": "ساختار پیام معتبر نیست."}
            )
            return

        event_type = content.get("type")
        if event_type == "ping":
            await self.send_json({"type": "pong"})
            return

        if event_type == "message.send":
            try:
                message = await self._create_message(
                    self.user_id,
                    self.group_id,
                    content.get("body"),
                )
                await self.send_json(
                    {"type": "message.accepted", "message_id": message["id"]}
                )
            except ValueError as exc:
                await self.send_json(
                    {"type": "error", "code": "validation_error", "message": str(exc)}
                )
            except LookupError as exc:
                await self.send_json(
                    {"type": "error", "code": "not_found", "message": str(exc)}
                )
            except PermissionError as exc:
                await self.send_json(
                    {"type": "error", "code": "forbidden", "message": str(exc)}
                )
            except Exception:
                logger.exception("Failed to create a WebSocket group chat message.")
                await self.send_json(
                    {"type": "error", "code": "server_error", "message": "ارسال پیام با خطا مواجه شد."}
                )
            return

        if event_type in {"typing.start", "typing.stop"}:
            try:
                await self._assert_membership(self.user_id, self.group_id)
            except (LookupError, PermissionError):
                await self.close(code=4403)
                return
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "group_chat_event",
                    "payload": {
                        "type": event_type,
                        "group_id": self.group_id,
                        "user_id": self.user_id,
                        "username": self.username,
                    },
                },
            )
            return

        await self.send_json(
            {
                "type": "error",
                "code": "unsupported_event",
                "message": "نوع رویداد پشتیبانی نمی‌شود.",
            }
        )

    async def group_chat_event(self, event):
        # Membership can be revoked while a socket is still connected. Recheck
        # before delivering group content so removed users stop receiving it.
        try:
            await self._assert_membership(self.user_id, self.group_id)
        except (LookupError, PermissionError):
            await self.close(code=4403)
            return
        except Exception:
            logger.exception("Failed to re-check community group membership.")
            await self.close(code=1011)
            return

        payload = event.get("payload") or {}
        if payload.get("user_id") == self.user_id and payload.get("type") in {
            "typing.start",
            "typing.stop",
        }:
            return

        outgoing = dict(payload)
        message = outgoing.get("chat_message")
        if isinstance(message, dict):
            message = dict(message)
            sender = message.get("sender") or {}
            message["is_mine"] = str(sender.get("id")) == self.user_id
            outgoing["chat_message"] = message

        await self.send_json(outgoing)


class ChallengeChatConsumer(AsyncJsonWebsocketConsumer):
    """Live chat transport for active participants of a challenge."""

    async def connect(self):
        user = self.scope.get("user")
        protocols = self.scope.get("subprotocols", [])

        if not getattr(user, "is_authenticated", False):
            await self.close(code=4401)
            return

        if "levelup-chat-v1" not in protocols:
            await self.close(code=4406)
            return

        raw_challenge_id = (
            self.scope.get("url_route", {}).get("kwargs", {}).get("challenge_id")
        )
        try:
            self.challenge_id = str(UUID(str(raw_challenge_id)))
        except (TypeError, ValueError, AttributeError):
            await self.close(code=4400)
            return

        try:
            await self._assert_participant(user.pk, self.challenge_id)
        except PermissionError:
            await self.close(code=4403)
            return
        except ValueError:
            await self.close(code=4400)
            return
        except Exception:
            logger.exception("Failed to authorize challenge chat WebSocket.")
            await self.close(code=1011)
            return

        self.user_id = str(user.pk)
        self.username = user.username
        self.room_group_name = challenge_chat_channel_name(self.challenge_id)

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept(subprotocol="levelup-chat-v1")
        await self.send_json(
            {
                "type": "connection.ready",
                "room": {
                    "kind": "challenge",
                    "challenge_id": self.challenge_id,
                },
                "user": {
                    "id": self.user_id,
                    "username": self.username,
                },
            }
        )

    async def disconnect(self, close_code):
        room_group_name = getattr(self, "room_group_name", None)
        if room_group_name:
            await self.channel_layer.group_discard(room_group_name, self.channel_name)

    @database_sync_to_async
    def _assert_participant(self, user_id, challenge_id):
        return assert_active_challenge_chat_participant(user_id, challenge_id)

    @database_sync_to_async
    def _create_message(self, user_id, challenge_id, body):
        return create_challenge_message(user_id, challenge_id, body)

    async def receive_json(self, content, **kwargs):
        if not isinstance(content, dict):
            await self.send_json(
                {
                    "type": "error",
                    "code": "invalid_payload",
                    "message": "ساختار پیام معتبر نیست.",
                }
            )
            return

        event_type = content.get("type")
        if event_type == "ping":
            await self.send_json({"type": "pong"})
            return

        if event_type == "message.send":
            try:
                message = await self._create_message(
                    self.user_id,
                    self.challenge_id,
                    content.get("body"),
                )
                await self.send_json(
                    {"type": "message.accepted", "message_id": message["id"]}
                )
            except ValueError as exc:
                await self.send_json(
                    {"type": "error", "code": "validation_error", "message": str(exc)}
                )
            except PermissionError as exc:
                await self.send_json(
                    {"type": "error", "code": "forbidden", "message": str(exc)}
                )
            except LookupError as exc:
                await self.send_json(
                    {"type": "error", "code": "not_found", "message": str(exc)}
                )
            except Exception:
                logger.exception("Failed to create a WebSocket challenge chat message.")
                await self.send_json(
                    {
                        "type": "error",
                        "code": "server_error",
                        "message": "ارسال پیام چالش با خطا مواجه شد.",
                    }
                )
            return

        if event_type in {"typing.start", "typing.stop"}:
            try:
                await self._assert_participant(self.user_id, self.challenge_id)
            except (PermissionError, ValueError):
                await self.close(code=4403)
                return
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "challenge_chat_event",
                    "payload": {
                        "type": event_type,
                        "challenge_id": self.challenge_id,
                        "user_id": self.user_id,
                        "username": self.username,
                    },
                },
            )
            return

        await self.send_json(
            {
                "type": "error",
                "code": "unsupported_event",
                "message": "نوع رویداد پشتیبانی نمی‌شود.",
            }
        )

    async def challenge_chat_event(self, event):
        # Revalidate on every delivery so users who left or were removed stop
        # receiving challenge content without needing a server restart.
        try:
            await self._assert_participant(self.user_id, self.challenge_id)
        except (PermissionError, ValueError):
            await self.close(code=4403)
            return
        except Exception:
            logger.exception("Failed to re-check challenge chat participation.")
            await self.close(code=1011)
            return

        payload = event.get("payload") or {}
        if payload.get("user_id") == self.user_id and payload.get("type") in {
            "typing.start",
            "typing.stop",
        }:
            return

        outgoing = dict(payload)
        message = outgoing.get("chat_message")
        if isinstance(message, dict):
            message = dict(message)
            sender = message.get("sender") or {}
            message["is_mine"] = str(sender.get("id")) == self.user_id
            outgoing["chat_message"] = message

        await self.send_json(outgoing)
