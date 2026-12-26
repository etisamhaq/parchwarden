import uuid

from django.db import models

from contracts.crypto import EncryptedJSONField


class ContactMessage(models.Model):
    """A message from the public website: name, email, company and text, encrypted."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    data = EncryptedJSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
