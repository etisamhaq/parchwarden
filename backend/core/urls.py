from django.conf import settings
from django.http import JsonResponse
from django.urls import include, path

urlpatterns = [
    path('health', lambda _r: JsonResponse({'status': 'ok'})),
    # Public, so the sign-in page can warn before anyone uploads a contract.
    path('api/server/', lambda _r: JsonResponse({'cloud_test_host': settings.CLOUD_TEST_HOST})),
    path('api/auth/', include('accounts.urls')),
    path('api/', include('contact.urls')),
    path('api/', include('contracts.urls')),
]
