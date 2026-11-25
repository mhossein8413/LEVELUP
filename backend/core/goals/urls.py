from django.urls import path , include
from . import views

urlpatterns = [
    path('api/v1/' , include("goals.api.v1.urls"))
   
]