'use strict';

const MODEL = 'gpt-image-2.6-sunburst';
const GEMINI_MODEL = 'gemini-3.1-flash-image';
const SIZES = ['1024x1024', '1536x1024', '1024x1536'];
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

async function generateImage({ apiKey, prompt, size, reference }, request = fetch) {
  if (!apiKey) throw new Error('Enter an OpenAI API key to generate a review image.');
  if (!SIZES.includes(size)) throw new Error('Choose an image size.');
  const parameters = { model: MODEL, prompt, size, quality: 'medium', output_format: 'png' };
  const headers = { Authorization: 'Bearer ' + apiKey };
  let body;
  if (reference) {
    body = new FormData();
    for (const [name, value] of Object.entries(parameters)) body.set(name, value);
    body.set('image[]', new Blob([reference.bytes], { type: reference.type }), reference.name);
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(parameters);
  }
  const endpoint = reference ? 'edits' : 'generations';
  const response = await request('https://api.openai.com/v1/images/' + endpoint, {
    method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(6 * 60 * 1000),
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error('OpenAI rejected the API key.');
    if (response.status === 429) throw new Error('OpenAI reported a rate or billing limit.');
    const detail = await response.json().catch(() => null);
    const code = detail?.error?.code;
    const suffix = typeof code === 'string' && /^[a-z0-9_]{1,80}$/i.test(code) ? ` (${code})` : '';
    throw new Error(`OpenAI could not generate the image. HTTP ${response.status}${suffix}.`);
  }
  const encoded = (await response.json()).data?.[0]?.b64_json;
  if (typeof encoded !== 'string' || encoded.length > 16 * 1024 * 1024) throw new Error('OpenAI returned no image or the image was too large.');
  const image = Buffer.from(encoded, 'base64');
  if (!image.subarray(0, 8).equals(PNG)) throw new Error('OpenAI did not return a PNG image.');
  return image;
}

async function generateGeminiImage({ apiKey, prompt, size, reference }, request = fetch) {
  if (!apiKey) throw new Error('Enter a Gemini API key in the project image settings.');
  if (!SIZES.includes(size)) throw new Error('Choose an image size.');
  const aspectRatio = { '1024x1024': '1:1', '1536x1024': '3:2', '1024x1536': '2:3' }[size];
  const parts = [{ text: prompt }];
  if (reference) {
    parts.push({ inlineData: { mimeType: reference.type, data: reference.bytes.toString('base64') } });
  }
  const response = await request('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODEL + ':generateContent', {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio } },
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(6 * 60 * 1000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 429) throw new Error('Gemini reported a rate or billing limit.');
    if ([401, 403].includes(response.status) || result?.error?.details?.some?.(detail => detail.reason === 'API_KEY_INVALID')) {
      throw new Error('Gemini rejected the API key or this key cannot access the image model.');
    }
    throw new Error('Gemini could not generate the image. HTTP ' + response.status + '.');
  }
  const encoded = result?.candidates?.flatMap(candidate => candidate.content?.parts ?? [])
    .find(part => !part.thought && part.inlineData?.mimeType?.startsWith('image/'))?.inlineData.data;
  if (typeof encoded !== 'string' || !encoded.length || encoded.length > 16 * 1024 * 1024) {
    throw new Error('Gemini returned no image or the image was too large.');
  }
  return Buffer.from(encoded, 'base64');
}

module.exports = { MODEL, GEMINI_MODEL, SIZES, generateImage, generateGeminiImage };
