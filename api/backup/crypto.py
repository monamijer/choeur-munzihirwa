"""Passphrase encryption of backup files: scrypt key derivation, then Fernet."""
import base64
import gzip
import os

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

MAGIC = b"CHOIR1"
SALT_SIZE = 16


def _cipher(passphrase, salt):
    key = Scrypt(salt=salt, length=32, n=2**15, r=8, p=1).derive(passphrase.encode())
    return Fernet(base64.urlsafe_b64encode(key))


def seal(text, passphrase):
    salt = os.urandom(SALT_SIZE)
    return MAGIC + salt + _cipher(passphrase, salt).encrypt(gzip.compress(text.encode()))


def unseal(blob, passphrase):
    if not blob.startswith(MAGIC):
        raise ValueError("Not a backup file")
    salt, token = blob[len(MAGIC):][:SALT_SIZE], blob[len(MAGIC) + SALT_SIZE:]
    try:
        return gzip.decompress(_cipher(passphrase, salt).decrypt(token)).decode()
    except InvalidToken as error:
        raise ValueError("Wrong passphrase or damaged file") from error
