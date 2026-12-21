"""Single-use ticket authentication for Django Channels WebSockets."""

import hashlib
import logging
import re

from channels.db import database_sync_to_async
from django.db import connection

from accounts.api.v1.authentication import SQLUser

logger = logging.getLogger(__name__)

TICKET_PROTOCOL_PREFIX = "ticket."
TICKET_PATTERN = re.compile(r"^[A-Za-z0-9_-]{40,128}$")


def _consume_ticket_and_load_user(ticket_hash):
    """Atomically consume a ticket and return its active SQL user, if valid."""
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE public.websocket_auth_tickets AS ticket
            SET consumed_at = CURRENT_TIMESTAMP
            FROM public.users AS app_user
            WHERE ticket.token_hash = %s
              AND ticket.user_id = app_user.id
              AND ticket.expires_at > CURRENT_TIMESTAMP
              AND ticket.consumed_at IS NULL
              AND app_user.is_active = TRUE
            RETURNING
                app_user.id,
                app_user.username,
                app_user.email,
                app_user.is_active,
                app_user.is_staff,
                app_user.is_superuser
            """,
            [ticket_hash],
        )
        return cursor.fetchone()


class OneTimeWebSocketTicketAuthMiddleware:
    """Authenticate a WebSocket using ``ticket.<value>`` subprotocol data.

    The browser sends two offered subprotocols:
      - ``levelup-chat-v1`` (the negotiated application protocol)
      - ``ticket.<one-time-ticket>`` (consumed before routing)

    The ticket is never put into the URL and cannot be reused after a
    successful consume operation.
    """

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "websocket":
            await self.inner(scope, receive, send)
            return

        ticket = None
        for protocol in scope.get("subprotocols", []):
            if isinstance(protocol, str) and protocol.startswith(TICKET_PROTOCOL_PREFIX):
                ticket = protocol[len(TICKET_PROTOCOL_PREFIX):]
                break

        if not ticket or not TICKET_PATTERN.fullmatch(ticket):
            await send({"type": "websocket.close", "code": 4401})
            return

        ticket_hash = hashlib.sha256(ticket.encode("utf-8")).hexdigest()

        try:
            user_row = await database_sync_to_async(
                _consume_ticket_and_load_user,
                thread_sensitive=True,
            )(ticket_hash)
        except Exception:
            logger.exception("WebSocket ticket authentication failed.")
            await send({"type": "websocket.close", "code": 1011})
            return

        if user_row is None:
            await send({"type": "websocket.close", "code": 4401})
            return

        user = SQLUser(
            user_id=user_row[0],
            username=user_row[1],
            email=user_row[2],
            is_active=user_row[3],
            is_staff=user_row[4],
            is_superuser=user_row[5],
        )

        authenticated_scope = dict(scope)
        authenticated_scope["user"] = user
        await self.inner(authenticated_scope, receive, send)
