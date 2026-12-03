from cryptography.hazmat.primitives.asymmetric import rsa, padding, x25519
key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
ct = key.public_key().encrypt(msg, padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None))
shared = x25519.X25519PrivateKey.generate()
ctx.set_ecdh_curve("prime256v1")
