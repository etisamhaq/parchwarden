from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.crypto import constant_time_compare
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from contracts.models import Invite

from .models import User


def tokens(user):
    refresh = RefreshToken.for_user(user)
    return {'access': str(refresh.access_token), 'refresh': str(refresh)}


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    invite = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def validate(self, attrs):
        try:
            validate_password(attrs['password'], User(email=attrs['email']))
        except ValidationError as exc:
            raise serializers.ValidationError({'password': exc.messages})
        return attrs


class RegisterView(APIView):
    """The first account sets the server up, with SETUP_CODE if there is one. After that, invites only."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'auth'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            first = not User.objects.exists()
            # The first account runs the server, so it can read contact messages.
            user = User.objects.create_user(data['email'], data['password'], is_staff=first)
            if first:
                allowed = not settings.SETUP_CODE or constant_time_compare(data['invite'], settings.SETUP_CODE)
            else:
                allowed = Invite.redeem(data['invite'], user)
            if not allowed:
                transaction.set_rollback(True)
                return Response({'detail': 'You need a valid setup code to create the first account.' if first else
                                 'You need a valid invite code to create an account.'},
                                status=status.HTTP_403_FORBIDDEN)
        return Response(tokens(user), status=status.HTTP_201_CREATED)


class LoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        attrs['email'] = attrs['email'].strip().lower()
        return super().validate(attrs)


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_scope = 'auth'


class MeView(APIView):
    def get(self, request):
        return Response({'email': request.user.email, 'runs_server': request.user.is_staff})


class PasswordView(APIView):
    """Change the password. Other sessions end; this one gets fresh tokens."""

    throttle_scope = 'auth'

    def post(self, request):
        new = str(request.data.get('new', ''))
        if not request.user.check_password(str(request.data.get('current', ''))):
            return Response({'detail': 'The current password is wrong.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(new, request.user)
        except ValidationError as exc:
            return Response({'detail': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)
        request.user.set_password(new)
        request.user.save(update_fields=['password'])
        return Response(tokens(request.user))
