import hashlib
import secrets
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

from .crypto import EncryptedJSONField


class Base(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True


class Workspace(Base):
    """One client or firm. Nothing is ever visible across workspaces."""

    name = models.CharField(max_length=120)
    retention_days = models.PositiveIntegerField(default=365)


class Membership(Base):
    OWNER, REVIEWER, VIEWER = 'owner', 'reviewer', 'viewer'
    ROLES = [(OWNER, 'Owner'), (REVIEWER, 'Reviewer'), (VIEWER, 'Viewer')]

    workspace = models.ForeignKey(Workspace, models.CASCADE, related_name='memberships')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, models.CASCADE, related_name='memberships')
    role = models.CharField(max_length=10, choices=ROLES)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['workspace', 'user'], name='one_role_per_member')]


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


class Invite(Base):
    workspace = models.ForeignKey(Workspace, models.CASCADE, related_name='invites')
    role = models.CharField(max_length=10, choices=Membership.ROLES)
    code_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()

    @classmethod
    def issue(cls, workspace, role) -> str:
        """Create an invite and return its code, which is never stored."""
        code = secrets.token_urlsafe(24)
        cls.objects.create(workspace=workspace, role=role, code_hash=_hash(code),
                           expires_at=timezone.now() + timedelta(days=7))
        return code

    @classmethod
    def redeem(cls, code: str, user) -> bool:
        """Use an invite once. Call inside a transaction."""
        invite = cls.objects.select_for_update().filter(
            code_hash=_hash(code or ''), expires_at__gt=timezone.now()).first()
        if invite is None:
            return False
        Membership.objects.get_or_create(workspace=invite.workspace, user=user,
                                         defaults={'role': invite.role})
        Event.log(invite.workspace, user, 'member.joined', role=invite.role)
        invite.delete()
        return True


class Contract(Base):
    workspace = models.ForeignKey(Workspace, models.CASCADE, related_name='contracts')
    vendor = models.CharField(max_length=200)
    title = models.CharField(max_length=200)
    reference = models.CharField(max_length=100, blank=True)
    critical = models.BooleanField()
    subcontracting = models.BooleanField()
    delete_on = models.DateField()

    class Meta:
        ordering = ['-created_at']


class Document(Base):
    """Extracted text only. The uploaded file itself is not kept."""

    contract = models.ForeignKey(Contract, models.CASCADE, related_name='documents')
    name = models.CharField(max_length=200)
    sha256 = models.CharField(max_length=64)
    text = EncryptedJSONField()
    page_starts = models.JSONField(default=list)
    warnings = models.JSONField(default=list)

    class Meta:
        ordering = ['created_at']


class Review(Base):
    QUEUED, RUNNING, DONE, FAILED = 'queued', 'running', 'done', 'failed'
    ACTIVE = (QUEUED, RUNNING)

    contract = models.ForeignKey(Contract, models.CASCADE, related_name='reviews')
    status = models.CharField(max_length=10, default=QUEUED, db_index=True)
    error = models.TextField(blank=True)
    progress = models.PositiveSmallIntegerField(default=0)
    # What was reviewed, so a result can be traced and marked outdated.
    inputs = models.JSONField()
    rulepack = models.JSONField()
    model = models.CharField(max_length=200, blank=True)
    claim = models.UUIDField(null=True)
    heartbeat_at = models.DateTimeField(null=True)
    finished_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [models.UniqueConstraint(
            fields=['contract'], condition=models.Q(status__in=['queued', 'running']),
            name='one_active_review_per_contract')]


class Finding(Base):
    review = models.ForeignKey(Review, models.CASCADE, related_name='findings')
    position = models.PositiveSmallIntegerField()
    rule_id = models.CharField(max_length=60)
    document = models.ForeignKey(Document, models.SET_NULL, null=True)
    # The model's answer: status, quote, location, gap, fix, note, rule text.
    result = EncryptedJSONField()
    # The person's answer: status, gap, fix, comment. Null until decided.
    decision = EncryptedJSONField(null=True)
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, models.SET_NULL, null=True)
    decided_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ['position']

    @property
    def final(self) -> dict:
        """The person's answer where there is one, otherwise the model's."""
        return {**self.result, **(self.decision or {})}


class RegisterEntry(Base):
    """One row of the firm's DORA register of information."""

    workspace = models.ForeignKey(Workspace, models.CASCADE, related_name='register')
    reference = models.CharField(max_length=100)
    data = EncryptedJSONField()

    class Meta:
        ordering = ['reference']
        constraints = [models.UniqueConstraint(fields=['workspace', 'reference'], name='one_row_per_reference')]


class Event(Base):
    """Activity log. Records who did what, never contract content."""

    workspace = models.ForeignKey(Workspace, models.CASCADE, related_name='events')
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, models.SET_NULL, null=True)
    action = models.CharField(max_length=60)
    detail = models.JSONField(default=dict)

    class Meta:
        ordering = ['-created_at']

    @classmethod
    def log(cls, workspace, actor, action, **detail):
        cls.objects.create(workspace=workspace, actor=actor, action=action, detail=detail)
