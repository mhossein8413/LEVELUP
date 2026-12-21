from django.contrib import admin
from django.urls import path , include
from django.conf import settings
from django.conf.urls.static import static

from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView,
)


urlpatterns = [
    # Django Admin
    path("admin/", admin.site.urls),
    
    # API Documentation - OpenAPI Schema
    path("api/schema/",SpectacularAPIView.as_view(),name="schema",),
    # Swagger UI
    path("api/docs/",SpectacularSwaggerView.as_view(url_name="schema"),name="swagger-ui",),
    # ReDoc
    path("api/redoc/",SpectacularRedocView.as_view(url_name="schema"),name="redoc",),

    # API Version 1
    path("accounts/",include("accounts.urls"),),
    path("catalog/",include("catalog.urls"),),
    path("goals/",include("goals.urls"),),
    path("atracking/",include("tracking.urls"),),
    path("analytics/",include("analytics.urls"),),
    path("gamification/",include("gamification.urls"),),
    path("challenges/",include("challenges.urls"),),
    path("notifications/",include("notifications.urls"),),
    path("community/",include("community.urls"),),
    path("social/",include("social_feed.urls"),),

]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL , document_root=settings.STATIC_ROOT)
    urlpatterns += static(settings.MEDIA_URL , document_root=settings.MEDIA_ROOT)