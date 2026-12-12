const { createHmac, timingSafeEqual } = require('node:crypto');
const { askOpenAI, readWhatsAppImage, sendWhatsAppText } = require('./services');

function signatureMatches(body, headers, secret) {
  const signature = Object.entries(headers ?? {}).find(([name]) => name.toLowerCase() === 'x-hub-signature-256')?.[1];
  if (typeof signature !== 'string' || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;

  const expected = createHmac('sha256', secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
}

exports.handler = async function receiveWebhook(event) {
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) return { statusCode: 503, body: '' };
  if (typeof event.body !== 'string') return { statusCode: 400, body: '' };

  const rawBody = Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8');
  if (!signatureMatches(rawBody, event.headers, appSecret)) return { statusCode: 401, body: '' };

  let eventBody;
  try {
    eventBody = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return { statusCode: 400, body: '' };
  }

  const phoneId = process.env.WA_PHONE_NUMBER_ID;
  if (!/^\d+$/.test(phoneId ?? '')) return { statusCode: 503, body: '' };
  if (eventBody?.object !== 'whatsapp_business_account' || !Array.isArray(eventBody.entry)) {
    return { statusCode: 400, body: '' };
  }

  try {
    for (const entry of eventBody.entry) {
      if (!Array.isArray(entry?.changes)) continue;
      for (const change of entry.changes) {
        const value = change?.value;
        if (value?.metadata?.phone_number_id !== phoneId || !Array.isArray(value.messages)) continue;

        for (const message of value.messages) {
          if (!/^\d+$/.test(message?.from ?? '')) continue;

          let prompt;
          if (message.type === 'text') {
            prompt = message.text?.body;
          } else if (message.type === 'image' && /^\d+$/.test(message.image?.id ?? '')) {
            const extracted = await readWhatsAppImage(message.image.id, phoneId);
            prompt = [message.image.caption, extracted].filter(Boolean).join('\n\n');
          }

          if (typeof prompt !== 'string' || !prompt.trim()) continue;
          const answer = await askOpenAI(prompt);
          await sendWhatsAppText(phoneId, message.from, answer);
        }
      }
    }
    return { statusCode: 200, body: '' };
  } catch {
    console.error('WhatsApp webhook processing failed');
    return { statusCode: 502, body: '' };
  }
};
