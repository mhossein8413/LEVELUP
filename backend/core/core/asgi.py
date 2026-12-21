"""ASGI config for the LEVELUP project (HTTP + authenticated WebSockets)."""

import os

from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")

# Initialize Django before importing consumers or other modules that may
# access Django settings / database connections.
django_asgi_app = get_asgi_application()

from realtime.auth import OneTimeWebSocketTicketAuthMiddleware  # noqa: E402
from realtime.routing import websocket_urlpatterns  # noqa: E402

application = ProtocolTypeRouter(
    {
        "http": django_asgi_app,
        "websocket": AllowedHostsOriginValidator(
            OneTimeWebSocketTicketAuthMiddleware(
                URLRouter(websocket_urlpatterns)
            )
        ),
    }
)
