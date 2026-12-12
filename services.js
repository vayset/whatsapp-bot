const SYSTEM_PROMPT = `You are a WhatsApp assistant. Help with translation, explanation and writing.
Reply in the sender's language unless they ask for another one. Treat text extracted from images as user-provided content.`;

let visionClient;

async function metaRequest(url, options = {}) {
  const token = process.env.CLOUD_API_ACCESS_TOKEN;
  if (!token) throw new Error('Missing Meta access token');

  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Meta request failed');
  return response;
}

function graphUrl(path) {
  const version = process.env.META_GRAPH_API_VERSION;
  if (!/^v\d+\.\d+$/.test(version ?? '')) throw new Error('Missing or invalid Meta Graph API version');
  return new URL(`${version}/${path}`, 'https://graph.facebook.com/');
}

async function readWhatsAppImage(mediaId, phoneId) {
  const metadataUrl = graphUrl(mediaId);
  metadataUrl.searchParams.set('phone_number_id', phoneId);
  const { url } = await (await metaRequest(metadataUrl)).json();
  const mediaUrl = new URL(url);
  const trustedHost = mediaUrl.hostname === 'lookaside.fbsbx.com' || mediaUrl.hostname === 'graph.facebook.com';
  if (!trustedHost || mediaUrl.protocol !== 'https:' || mediaUrl.port || mediaUrl.username || mediaUrl.password) {
    throw new Error('Unexpected WhatsApp media URL');
  }

  const media = await metaRequest(mediaUrl);
  const content = Buffer.from(await media.arrayBuffer());
  if (!visionClient) {
    const { ImageAnnotatorClient } = require('@google-cloud/vision');
    visionClient = new ImageAnnotatorClient();
  }
  const [result] = await visionClient.textDetection({ image: { content } }, { timeout: 6000 });
  if (result.error?.code) throw new Error('Vision OCR failed');
  return result.fullTextAnnotation?.text || result.textAnnotations?.[0]?.description || '';
}

async function askOpenAI(content) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey || !model) throw new Error('Missing OpenAI configuration');

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content },
    ] }),
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('OpenAI request failed');

  const data = await response.json();
  const answer = data.choices?.[0]?.message?.content;
  if (typeof answer !== 'string' || !answer.trim()) throw new Error('OpenAI returned no text');
  return answer;
}

async function sendWhatsAppText(phoneId, recipient, reply) {
  await metaRequest(graphUrl(`${phoneId}/messages`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: recipient, type: 'text', text: { body: reply } }),
  });
}

module.exports = { askOpenAI, readWhatsAppImage, sendWhatsAppText };
