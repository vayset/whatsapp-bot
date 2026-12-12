const { timingSafeEqual } = require('node:crypto');

exports.handler = async function verifyWebhook(event) {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expected) return { statusCode: 503, body: '' };

  const query = event.queryStringParameters ?? {};
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];
  if (query['hub.mode'] !== 'subscribe' || typeof token !== 'string' || typeof challenge !== 'string') {
    return { statusCode: 403, body: '' };
  }

  const supplied = Buffer.from(token);
  const configured = Buffer.from(expected);
  if (supplied.length !== configured.length || !timingSafeEqual(supplied, configured)) {
    return { statusCode: 403, body: '' };
  }

  return { statusCode: 200, headers: { 'content-type': 'text/plain' }, body: challenge };
};
