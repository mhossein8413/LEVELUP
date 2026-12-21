"""REST endpoint for issuing one-time WebSocket authentication tickets."""

import hashlib
import secrets
from django.conf import settings
from django.db import connection, transaction
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView


class WebSocketTicketAPIView(APIView):
    """Issue a short-lived, single-use ticket for a browser WebSocket."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        ttl_seconds = int(
            getattr(settings, "WEBSOCKET_AUTH_TICKET_TTL_SECONDS", 60)
        )
        if ttl_seconds < 15 or ttl_seconds > 120:
            ttl_seconds = 60

        raw_ticket = secrets.token_urlsafe(48)
        ticket_hash = hashlib.sha256(
            raw_ticket.encode("utf-8")
        ).hexdigest()
        # Keep the raw ticket out of the database. Only its SHA-256 hash is
        # stored; the raw value is returned once to the authenticated client.
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    DELETE FROM public.websocket_auth_tickets
                    WHERE expires_at <= CURRENT_TIMESTAMP
                       OR consumed_at <= CURRENT_TIMESTAMP - INTERVAL '1 day'
                    """
                )
                cursor.execute(
                    """
                    INSERT INTO public.websocket_auth_tickets (
                        token_hash,
                        user_id,
                        expires_at
                    )
                    VALUES (
                        %s,
                        %s,
                        CURRENT_TIMESTAMP + (%s * INTERVAL '1 second')
                    )
                    RETURNING expires_at
                    """,
                    [ticket_hash, request.user.pk, ttl_seconds],
                )
                saved_expiry = cursor.fetchone()[0]

        return Response(
            {
                "success": True,
                "message": "مجوز یک‌بارمصرف اتصال بلادرنگ صادر شد.",
                "ticket": raw_ticket,
                "expires_in_seconds": ttl_seconds,
                "expires_at": saved_expiry.isoformat(),
                "subprotocol": "levelup-chat-v1",
                "ticket_subprotocol_prefix": "ticket.",
            },
            status=201,
        )
