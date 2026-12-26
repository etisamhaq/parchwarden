"""Django settings for Parchwarden. Everything deployment-specific comes from env."""
import os
from datetime import timedelta
from pathlib import Path

import dj_database_url
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / '.env')


def _list(name: str, default: str = '') -> list[str]:
    return [v.strip() for v in os.getenv(name, default).split(',') if v.strip()]


DEBUG = os.getenv('DEBUG', 'False') == 'True'
SECRET_KEY = os.getenv('SECRET_KEY', '')
if not SECRET_KEY:
    if not DEBUG:
        raise RuntimeError('SECRET_KEY must be set when DEBUG is off.')
    SECRET_KEY = 'dev-only-key-never-use-this-in-production'

# When set, the first account on a new server must give this code. Set it on any
# server that strangers can reach before you have signed up.
SETUP_CODE = os.getenv('SETUP_CODE', '')

ALLOWED_HOSTS = _list('ALLOWED_HOSTS', 'localhost,127.0.0.1')

INSTALLED_APPS = [
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',
    'accounts',
    'contracts',
    'contact',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'core.urls'
WSGI_APPLICATION = 'core.wsgi.application'
DATABASES = {'default': dj_database_url.config(default=f'sqlite:///{BASE_DIR / "db.sqlite3"}')}

AUTH_USER_MODEL = 'accounts.User'
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': f'django.contrib.auth.password_validation.{n}'}
    for n in ('UserAttributeSimilarityValidator', 'MinimumLengthValidator',
              'CommonPasswordValidator', 'NumericPasswordValidator')
]

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
USE_TZ = True
TIME_ZONE = 'UTC'

CORS_ALLOWED_ORIGINS = _list('CORS_ALLOWED_ORIGINS', 'http://localhost:5173')
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

REST_FRAMEWORK = {
    # Proxies in front of Django, so rate limits use the real client address.
    'NUM_PROXIES': int(os.getenv('NUM_PROXIES', '0')),
    'DEFAULT_AUTHENTICATION_CLASSES': ['rest_framework_simplejwt.authentication.JWTAuthentication'],
    'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.IsAuthenticated'],
    'DEFAULT_RENDERER_CLASSES': ['rest_framework.renderers.JSONRenderer'],
    'DEFAULT_THROTTLE_CLASSES': ['rest_framework.throttling.ScopedRateThrottle'],
    'DEFAULT_THROTTLE_RATES': {'auth': '20/hour', 'review': '60/hour', 'upload': '200/hour', 'contact': '5/hour'},
}
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=1),
    # Changing a password signs out every other session.
    'CHECK_REVOKE_TOKEN': True,
}

# ── Private model ───────────────────────────────────────────────────────────
# The ONLY model endpoint. There is deliberately no cloud provider and no
# fallback. Any OpenAI-compatible server works (vLLM, Ollama, llama.cpp).
PRIVATE_LLM_BASE_URL = os.getenv('PRIVATE_LLM_BASE_URL', '')
PRIVATE_LLM_MODEL = os.getenv('PRIVATE_LLM_MODEL', '')
PRIVATE_LLM_API_KEY = os.getenv('PRIVATE_LLM_API_KEY', '')
PRIVATE_LLM_TIMEOUT = int(os.getenv('PRIVATE_LLM_TIMEOUT', '180'))
# Hosts that are yours but do not resolve to a private address. Listing a host
# here is a statement that you control it.
PRIVATE_LLM_TRUSTED_HOSTS = _list('PRIVATE_LLM_TRUSTED_HOSTS')

# For demos only: one cloud AI host that may receive contracts, such as
# api.groq.com. Every page then warns that contracts leave this server.
CLOUD_TEST_HOST = os.getenv('CLOUD_TEST_HOST', '').strip().lower()
# For reasoning models that accept it: low, medium or high. Empty sends nothing.
PRIVATE_LLM_REASONING_EFFORT = os.getenv('PRIVATE_LLM_REASONING_EFFORT', '')

# Messages from the website's contact form are deleted after this many days.
CONTACT_RETENTION_DAYS = 180

# Longer contracts are refused with a clear message, never silently cut.
MAX_CONTRACT_CHARS = int(os.getenv('MAX_CONTRACT_CHARS', '200000'))
MAX_UPLOAD_BYTES = int(os.getenv('MAX_UPLOAD_BYTES', str(15 * 1024 * 1024)))
MAX_PDF_PAGES = 500

# ── Text recognition for scans ──────────────────────────────────────────────
# Runs on this server with Tesseract. Language codes are joined with +, such as
# eng+deu. Each extra language is slower and can add mistakes.
OCR_LANGUAGES = os.getenv('OCR_LANGUAGES', 'eng')
OCR_PROCESSES = int(os.getenv('OCR_PROCESSES', '4'))
OCR_TIMEOUT = 240  # seconds for one file; keep below the nginx proxy timeout
MAX_SCANNED_PAGES = int(os.getenv('MAX_SCANNED_PAGES', '60'))

# ── Encryption at rest ──────────────────────────────────────────────────────
# Comma-separated Fernet keys. The first encrypts; all can decrypt, so put a new
# key in front to rotate. Losing these keys means losing the stored contracts.
DATA_ENCRYPTION_KEYS = _list('DATA_ENCRYPTION_KEYS')
if not DATA_ENCRYPTION_KEYS:
    if not DEBUG:
        raise RuntimeError('DATA_ENCRYPTION_KEYS must be set when DEBUG is off.')
    DATA_ENCRYPTION_KEYS = ['ZGV2LW9ubHkta2V5LW5vdC1mb3ItcHJvZHVjdGlvbiE=']
