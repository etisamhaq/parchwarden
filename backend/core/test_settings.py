import os

import dj_database_url

os.environ['DEBUG'] = 'True'
from .settings import *  # noqa: E402,F401,F403

DATABASES = {'default': dj_database_url.parse(os.getenv('TEST_DATABASE_URL', 'sqlite://:memory:'))}
PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']
REST_FRAMEWORK = {**REST_FRAMEWORK, 'DEFAULT_THROTTLE_RATES': {'auth': None, 'review': None, 'upload': None, 'contact': None}}  # noqa: F405
# Never inherit a real endpoint from a developer's .env.
PRIVATE_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
PRIVATE_LLM_MODEL = 'test-model'
PRIVATE_LLM_API_KEY = ''
PRIVATE_LLM_TRUSTED_HOSTS = []
CLOUD_TEST_HOST = ''
PRIVATE_LLM_REASONING_EFFORT = ''
SETUP_CODE = ''
