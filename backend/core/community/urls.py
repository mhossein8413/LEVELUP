from django.urls import include, path


urlpatterns = [
    path("api/v1/", include("community.api.v1.urls")),
]
