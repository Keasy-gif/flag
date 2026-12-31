// Voix réaliste via ElevenLabs. Variables : ELEVENLABS_API_KEY (obligatoire), ELEVENLABS_VOICE_ID (optionnelle).
import { autorise } from './_abo.js';
import { compter } from './_limite.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!autorise(req)) return res.status(402).json({ error: 'plus' });
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return res.status(501).json({ error: 'voix réaliste non configurée' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const text = String((body && body.text) || '').trim().slice(0, 400);
  if (!text) return res.status(400).json({ error: 'texte vide' });
  const appel = compter(req, res, 'voix');
  if (!appel) return;
  const FALLBACK = process.env.ELEVENLABS_FALLBACK_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb';
  const asked = body && typeof body.voice === 'string' && /^[A-Za-z0-9]{16,32}$/.test(body.voice) ? body.voice : null;
  const primary = asked || process.env.ELEVENLABS_VOICE_ID || FALLBACK;
  const call = (voice) => fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL || 'eleven_flash_v2_5', language_code: 'fr', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true } })
  });
  try {
    let r = await call(primary), used = primary;
    if (!r.ok && primary !== FALLBACK && (r.status === 402 || r.status === 401 || r.status === 403 || r.status === 404)) { r = await call(FALLBACK); used = FALLBACK; }
    if (!r.ok) { appel.rendre(); const t = await r.text(); return res.status(r.status === 429 ? 429 : 502).json({ error: t.slice(0, 300) }); }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('content-type', 'audio/mpeg');
    res.setHeader('x-buddy-voice', used);
    res.setHeader('cache-control', 'no-store');
    return res.status(200).send(buf);
  } catch (e) {
    appel.rendre();
    return res.status(502).json({ error: 'voix injoignable' });
  }
}
