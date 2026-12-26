"""The private model client.

This is the product's central promise, so it is small and strict:

- one endpoint, chosen by the operator; no cloud provider and no fallback
- the endpoint must be on a private network, or explicitly named as trusted
- proxy environment variables and HTTP redirects are ignored, because either
  could quietly send a contract somewhere else
- failure is an error the user sees, never a reroute
- a server that quietly shortens the contract is caught and reported
"""
from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlsplit

import httpx
from django.conf import settings


#: More characters per token than this means the server shortened the prompt.
MAX_CHARS_PER_TOKEN = 8


class PrivateModelError(Exception):
    """The private model could not be used. Nothing was sent anywhere else."""


def _is_private(address: str) -> bool:
    ip = ipaddress.ip_address(address.split('%')[0])
    return ip.is_loopback or (ip.is_private and not ip.is_unspecified)


def checked_base_url() -> str:
    """Return the endpoint, or raise if contracts must not be sent to it."""
    base = (settings.PRIVATE_LLM_BASE_URL or '').rstrip('/')
    if not base or not settings.PRIVATE_LLM_MODEL:
        raise PrivateModelError('No private model is configured.')
    parts = urlsplit(base)
    if parts.scheme not in ('http', 'https') or not parts.hostname:
        raise PrivateModelError('The private model address is not valid.')
    if parts.hostname in settings.PRIVATE_LLM_TRUSTED_HOSTS:
        if parts.scheme != 'https':
            raise PrivateModelError('A trusted host outside the private network must use HTTPS.')
        return base
    try:
        found = {i[4][0] for i in socket.getaddrinfo(parts.hostname, parts.port or 80)}
    except OSError as exc:
        raise PrivateModelError('The private model address could not be found.') from exc
    if not found or not all(_is_private(a) for a in found):
        raise PrivateModelError(
            'The model address is on the public internet, so the contract was not sent. '
            'If you control that server, add it to PRIVATE_LLM_TRUSTED_HOSTS.'
        )
    return base


def ask(system: str, user: str, *, max_tokens: int = 3000) -> str:
    base = checked_base_url()
    headers = {}
    if settings.PRIVATE_LLM_API_KEY:
        headers['Authorization'] = f'Bearer {settings.PRIVATE_LLM_API_KEY}'
    try:
        with httpx.Client(trust_env=False, follow_redirects=False,
                          timeout=settings.PRIVATE_LLM_TIMEOUT) as client:
            response = client.post(f'{base}/chat/completions', headers=headers, json={
                'model': settings.PRIVATE_LLM_MODEL,
                'messages': [{'role': 'system', 'content': system},
                             {'role': 'user', 'content': user}],
                'temperature': 0,
                'max_tokens': max_tokens,
            })
    except httpx.HTTPError as exc:
        raise PrivateModelError('The private model did not respond.') from exc
    if response.status_code != 200:
        raise PrivateModelError(f'The private model returned an error (HTTP {response.status_code}).')
    try:
        data = response.json()
        choice = data['choices'][0]
        # Some servers cut long prompts without saying so. English runs at about
        # 4-5 characters per token, so far fewer tokens than that means a cut.
        read = (data.get('usage') or {}).get('prompt_tokens')
        if read and read * MAX_CHARS_PER_TOKEN < len(system) + len(user):
            raise PrivateModelError(
                'The private model read only part of the contract. Increase its context window.')
        return choice['message']['content'] or ''
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        raise PrivateModelError('The private model sent a reply that could not be read.') from exc
