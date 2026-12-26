from django.shortcuts import get_object_or_404
from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ContactMessage

MAX_WAITING = 1000  # stops a flood from filling the database


class ContactSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    company = serializers.CharField(max_length=160, required=False, allow_blank=True, default='')
    message = serializers.CharField(max_length=4000)


class Contact(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'contact'

    def post(self, request):
        serializer = ContactSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if request.data.get('website'):  # a field people cannot see, so only bots fill it in
            return Response(status=204)
        if ContactMessage.objects.count() >= MAX_WAITING:
            return Response({'detail': 'The inbox is full. Please try again later.'}, status=503)
        ContactMessage.objects.create(data=serializer.validated_data)
        return Response(status=204)


class Messages(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        return Response([{'id': m.pk, 'created_at': m.created_at, **m.data} for m in ContactMessage.objects.all()])


class MessageDetail(APIView):
    permission_classes = [permissions.IsAdminUser]

    def delete(self, request, pk):
        get_object_or_404(ContactMessage, pk=pk).delete()
        return Response(status=204)
