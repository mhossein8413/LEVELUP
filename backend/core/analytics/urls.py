from django.urls import path , include
from . import views

urlpatterns = [
    path('api/v1/' , include("analytics.api.v1.urls"))
   
]