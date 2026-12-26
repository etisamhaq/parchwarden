from django.urls import path

from . import api

urlpatterns = [
    path('join/', api.Join.as_view()),
    path('workspaces/', api.Workspaces.as_view()),
    path('workspaces/<uuid:pk>/', api.WorkspaceDetail.as_view()),
    path('workspaces/<uuid:pk>/members/', api.Members.as_view()),
    path('workspaces/<uuid:pk>/events/', api.Events.as_view()),
    path('workspaces/<uuid:pk>/contracts/', api.Contracts.as_view()),
    path('workspaces/<uuid:pk>/register/', api.Register.as_view()),
    path('members/<uuid:pk>/', api.MemberDetail.as_view()),
    path('contracts/<uuid:pk>/', api.ContractDetail.as_view()),
    path('contracts/<uuid:pk>/documents/', api.Documents.as_view()),
    path('contracts/<uuid:pk>/reviews/', api.Reviews.as_view()),
    path('documents/<uuid:pk>/', api.DocumentDetail.as_view()),
    path('reviews/<uuid:pk>/', api.ReviewDetail.as_view()),
    path('reviews/<uuid:pk>/report/', api.ReviewReport.as_view()),
    path('findings/<uuid:pk>/decision/', api.Decision.as_view()),
]
