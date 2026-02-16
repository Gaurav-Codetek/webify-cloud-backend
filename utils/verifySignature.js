const crypto = require('crypto');

function verifySignature(req, secret) {
    const signature = req.headers['x-hub-signature-256'];
    const hmac = crypto.createHmac('sha256', secret);
    const digest = 'sha256=' + hmac.update(JSON.stringify(req.body)).digest('hex');
    return signature === digest;
}

module.exports = verifySignature;
