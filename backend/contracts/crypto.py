"""Encryption at rest for contract text and everything derived from it."""
import json

from cryptography.fernet import Fernet, MultiFernet
from django.conf import settings
from django.db import models


def _cipher() -> MultiFernet:
    return MultiFernet([Fernet(k) for k in settings.DATA_ENCRYPTION_KEYS])


class EncryptedJSONField(models.TextField):
    """Stores any JSON value encrypted. It cannot be searched in the database."""

    def get_prep_value(self, value):
        if value is None:
            return None
        return _cipher().encrypt(json.dumps(value, ensure_ascii=False).encode()).decode()

    def from_db_value(self, value, expression, connection):
        return None if value is None else json.loads(_cipher().decrypt(value.encode()))
