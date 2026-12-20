"""Prints a key pair for browser push alerts: python -m app.make_keys"""
import base64

from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


key = ec.generate_private_key(ec.SECP256R1())
print("VAPID_PUBLIC_KEY=" + b64(key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)))
print("VAPID_PRIVATE_KEY=" + b64(key.private_numbers().private_value.to_bytes(32, "big")))
