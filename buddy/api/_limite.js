// Limites d'usage de l'IA et de la voix, sans base de données.
//  1. un carnet signé, gardé par le téléphone et rapporté à chaque appel, compte par personne, par jour et par mois
//  2. la mémoire du serveur empêche de rejouer un vieux carnet ou d'en demander des neufs en boucle
//  3. seuls les appels venus de l'app elle-même passent
// Buddy+ est calé pour qu'un abonné qui utilise tout coûte moins que ce qu'il paie, même à l'année :
//   1 500 messages (environ 0,40 à 0,75 $) + 20 000 caractères de voix (1 $) par mois au maximum.
// Sans abonnement, à changer dans Vercel : BUDDY_MAX_IA (40 messages par jour) et BUDDY_MAX_VOIX (800 caractères par jour, environ 10 phrases)
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { client, nombre } from './_abo.js';

const PLUS = { ia: [300, 1500], voix: [2500, 20000] };           // [par jour, par mois], la voix en caractères
const libre = () => { const a = nombre('BUDDY_MAX_IA', 40), v = nombre('BUDDY_MAX_VOIX', 800); return { ia: [a, a * 10], voix: [v, v * 5] }; };
const jour = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

const sceau = (t) => createHmac('sha256', String(process.env.ANTHROPIC_API_KEY || process.env.ELEVENLABS_API_KEY || 'buddy')).update('carnet-v1.' + t).digest('base64url');
const ecrire = (c) => { const t = Buffer.from(JSON.stringify(c)).toString('base64url'); return t + '.' + sceau(t); };
function lire(x) {
  const [t, s] = String(x || '').split('.');
  if (!t || !s) return null;
  const a = Buffer.from(s), b = Buffer.from(sceau(t));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const c = JSON.parse(Buffer.from(t, 'base64url').toString()); return c && typeof c.i === 'string' && typeof c.j === 'string' ? c : null; } catch { return null; }
}
// ce qui compte encore aujourd'hui dans un vieux relevé : le jour repart à zéro chaque jour, le mois chaque mois
const depuis = (x, j) => { const d = x && x.j === j, m = x && x.j.slice(0, 7) === j.slice(0, 7); return { ia: d ? x.ia || 0 : 0, voix: d ? x.voix || 0 : 0, mia: m ? x.mia || 0 : 0, mvoix: m ? x.mvoix || 0 : 0 }; };

const vus = new Map();      // personne -> dernier relevé
const reseaux = new Map();  // adresse -> appels et carnets neufs sur l'heure en cours
// une école entière peut partager la même adresse : le plafond par réseau reste large
function reseau(ip, neuf) {
  if (reseaux.size > 20000) reseaux.clear();
  const t = Date.now(), r = reseaux.get(ip);
  const x = r && t - r.t < 36e5 ? r : { t, appels: 0, neufs: 0 };
  x.appels++; if (neuf) x.neufs++;
  reseaux.set(ip, x);
  return x.appels <= 1500 && x.neufs <= 200;
}
function memeSite(req) {
  const h = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  const o = req.headers.origin || req.headers.referer;
  if (o) { try { return new URL(o).host.toLowerCase() === h; } catch { return false; } }
  return req.headers['sec-fetch-site'] === 'same-origin';
}

// quoi : 'ia' (un message) ou 'voix' (n caractères). Renvoie null si l'appel est refusé (la réponse est déjà partie), sinon de quoi rembourser un appel raté
export function compter(req, res, quoi, n = 1) {
  if (!memeSite(req)) { res.status(403).json({ error: 'origine' }); return null; }
  const c = lire(req.headers['x-buddy-carnet']), ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '?';
  if (!reseau(ip, !c)) { res.status(429).json({ error: 'monde' }); return null; }
  const j = jour(), i = c ? c.i : randomBytes(9).toString('base64url'), abo = client(req), qui = abo ? 'c:' + abo : i;
  if (vus.size > 50000) vus.clear();
  const a = depuis(c, j), b = depuis(vus.get(qui), j), e = {};
  for (const k of Object.keys(a)) e[k] = Math.max(a[k], b[k]);
  const poser = () => { const x = { i, j, ...e }; vus.set(qui, x); res.setHeader('x-buddy-carnet', ecrire(x)); };
  const [parJour, parMois] = (abo ? PLUS : libre())[quoi], m = 'm' + quoi;
  const plein = e[m] >= parMois ? 'mois' : e[quoi] >= parJour ? 'jour' : '';
  if (plein) { poser(); res.status(429).json({ error: 'limite', periode: plein }); return null; }
  e[quoi] += n; e[m] += n; poser();
  return { rendre() { Object.assign(e, depuis(vus.get(qui), j)); e[quoi] = Math.max(0, e[quoi] - n); e[m] = Math.max(0, e[m] - n); poser(); } };
}
