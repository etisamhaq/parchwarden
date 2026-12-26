from django.http import JsonResponse
from django.urls import include, path

urlpatterns = [
    path('health', lambda _r: JsonResponse({'status': 'ok'})),
    path('api/auth/', include('accounts.urls')),
    path('api/', include('contracts.urls')),
]
