from django.urls import path

from . import views

urlpatterns = [
    path('contact/', views.Contact.as_view()),
    path('messages/', views.Messages.as_view()),
    path('messages/<uuid:pk>/', views.MessageDetail.as_view()),
]
