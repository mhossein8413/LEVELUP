from django.contrib import admin
from django.urls import path , include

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
]