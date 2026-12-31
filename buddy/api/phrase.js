// Les phrases toutes faites de Buddy : fabriquées une fois, gardées un an par Vercel et une semaine par le téléphone.
import { PHRASES, empreinte } from './_phrases.js';
import { dire, pret } from './_voix.js';
const TABLE = new Map(PHRASES.map((p) => [empreinte(p), p]));
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  const texte = TABLE.get(new URL(req.url, 'http://x').searchParams.get('k') || '');
  const non = (c, e) => { res.setHeader('cache-control', 'no-store'); return res.status(c).json({ error: e }); };
  if (!texte) return non(404, 'phrase inconnue');
  if (!pret()) return non(501, 'voix réaliste non configurée');
  try {
    const v = await dire(texte);
    if (!v.ok) return non(v.statut, v.error);
    res.setHeader('content-type', 'audio/mpeg');
    res.setHeader('cache-control', 'public, max-age=604800');
    res.setHeader('vercel-cdn-cache-control', 'public, max-age=31536000');
    return res.status(200).send(v.son);
  } catch (e) { return non(502, 'voix injoignable'); }
}
