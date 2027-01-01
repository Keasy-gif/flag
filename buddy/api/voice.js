// Une phrase dite par Buddy avec sa voix réaliste. Les phrases toutes faites passent par phrase.js, qui ne les paie qu'une fois.
import { autorise } from './_abo.js';
import { compter } from './_limite.js';
import { dire, pret } from './_voix.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!autorise(req)) return res.status(402).json({ error: 'plus' });
  if (!pret()) return res.status(501).json({ error: 'voix réaliste non configurée' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const text = String((body && body.text) || '').trim().slice(0, 400);
  if (!text) return res.status(400).json({ error: 'texte vide' });
  const appel = compter(req, res, 'voix', text.length);
  if (!appel) return;
  try {
    const v = await dire(text, body && typeof body.voice === 'string' && /^[A-Za-z0-9]{16,32}$/.test(body.voice) ? body.voice : null);
    if (!v.ok) { appel.rendre(); return res.status(v.statut).json({ error: v.error }); }
    res.setHeader('content-type', 'audio/mpeg');
    res.setHeader('x-buddy-voice', v.used);
    res.setHeader('cache-control', 'no-store');
    return res.status(200).send(v.son);
  } catch (e) {
    appel.rendre();
    return res.status(502).json({ error: 'voix injoignable' });
  }
}
