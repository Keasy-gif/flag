// Proxy Vercel vers l'API Claude. La clé reste côté serveur (variable ANTHROPIC_API_KEY).
import { autorise } from './_abo.js';
import { compter } from './_limite.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!autorise(req)) return res.status(402).json({ error: 'plus' });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(500).json({ error: 'ANTHROPIC_API_KEY manquante' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const prompt = String((body && body.prompt) || '').slice(0, 16000);
  const image = body && typeof body.image === 'string' ? body.image : null;
  if (!prompt) return res.status(400).json({ error: 'prompt vide' });
  if (image && image.length > 3_000_000) return res.status(413).json({ error: 'image trop lourde' });
  const appel = compter(req, res, 'ia');
  if (!appel) return;
  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
  content.push({ type: 'text', text: prompt });
  const ask = async (model) => {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 4000, messages: [{ role: 'user', content }] })
    });
    const j = await r.json().catch(() => ({}));
    if (j.usage) console.log('usage', model, image ? 'photo' : 'texte', j.usage.input_tokens, j.usage.output_tokens); // pour suivre le vrai coût, sans rien garder du message
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
    return { r, j, text };
  };
  try {
    const main = process.env.BUDDY_MODEL || 'claude-haiku-5-5';
    let { r, j, text } = await ask(main);
    if (!r.ok) appel.rendre();
    if (r.status === 429) return res.status(429).json({ error: 'rate_limited' });
    if (!r.ok) return res.status(502).json({ error: (j && j.error && j.error.message) || 'erreur API ' + r.status });
    if (!text) ({ r, j, text } = await ask(process.env.BUDDY_FALLBACK_MODEL || 'claude-sonnet-5-5'));
    if (!text) return res.status(502).json({ error: 'réponse vide (' + ((j && j.stop_reason) || '?') + ')' });
    return res.status(200).json({ text });
  } catch (e) {
    appel.rendre();
    return res.status(502).json({ error: 'API injoignable' });
  }
}
