const tls = require('tls');
const crypto = require('crypto');
tls.createServer({ ecdhCurve: 'prime256v1', maxVersion: 'TLSv1.2' });
const wrapped = crypto.publicEncrypt(publicKey, dataKey);
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const ecdh = crypto.createECDH('prime256v1');
jwt.sign(payload, key, { algorithm: 'RS256' });
const etag = crypto.createHash('md5').update(body).digest('hex');
const ok = tls.createServer({ ecdhCurve: 'X25519MLKEM768:X25519' });
const ignored = crypto.publicEncrypt(k, d); // pqready-ignore
