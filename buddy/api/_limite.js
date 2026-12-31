// Limites d'usage de l'IA et de la voix, sans base de données.
//  1. un carnet signé, gardé par le téléphone et rapporté à chaque appel, compte par personne et par jour
//  2. la mémoire du serveur empêche de rejouer un vieux carnet ou d'en demander des neufs en boucle
//  3. seuls les appels venus de l'app elle-même passent
// À changer dans Vercel si besoin : BUDDY_MAX_IA (40 par jour) et BUDDY_MAX_VOIX (25 par jour)
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { abonne } from './_abo.js';

const nb = (k, d) => { const v = parseInt(process.env[k] || '', 10); return Number.isFinite(v) && v >= 0 ? v : d; };
const max = (quoi, plus) => quoi === 'ia' ? (plus ? 150 : nb('BUDDY_MAX_IA', 40)) : (plus ? 120 : nb('BUDDY_MAX_VOIX', 25));
const jour = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

const sceau = (t) => createHmac('sha256', String(process.env.ANTHROPIC_API_KEY || process.env.ELEVENLABS_API_KEY || 'buddy')).update('carnet-v1.' + t).digest('base64url');
const ecrire = (c) => { const t = Buffer.from(JSON.stringify(c)).toString('base64url'); return t + '.' + sceau(t); };
function lire(x) {
  const [t, s] = String(x || '').split('.');
  if (!t || !s) return null;
  const a = Buffer.from(s), b = Buffer.from(sceau(t));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const c = JSON.parse(Buffer.from(t, 'base64url').toString()); return c && typeof c.i === 'string' ? c : null; } catch { return null; }
}

const carnets = new Map();  // identifiant du carnet -> ce qu'il a déjà utilisé aujourd'hui
const reseaux = new Map();  // adresse -> appels et carnets neufs sur l'heure en cours
let jourVu = '';
function menage(j) {
  if (jourVu !== j) { jourVu = j; carnets.clear(); }
  if (carnets.size > 50000) carnets.clear();
  if (reseaux.size > 20000) reseaux.clear();
}
// une école entière peut partager la même adresse : le plafond par réseau reste large
function reseau(ip, neuf) {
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

// Renvoie null si l'appel est refusé (la réponse est déjà partie), sinon de quoi rembourser un appel raté
export function compter(req, res, quoi) {
  if (!memeSite(req)) { res.status(403).json({ error: 'origine' }); return null; }
  const j = jour(); menage(j);
  let c = lire(req.headers['x-buddy-carnet']);
  const neuf = !c || c.j !== j;
  if (neuf) c = { i: c ? c.i : randomBytes(9).toString('base64url'), j, ia: 0, voix: 0 };
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '?';
  if (!reseau(ip, neuf)) { res.status(429).json({ error: 'monde' }); return null; }
  const vu = carnets.get(c.i) || { ia: 0, voix: 0 };
  const etat = { ia: Math.max(c.ia || 0, vu.ia), voix: Math.max(c.voix || 0, vu.voix) };
  const poser = () => { carnets.set(c.i, etat); res.setHeader('x-buddy-carnet', ecrire({ i: c.i, j, ...etat })); };
  const m = max(quoi, abonne(req));
  if (etat[quoi] >= m) { poser(); res.status(429).json({ error: 'limite', max: m }); return null; }
  etat[quoi]++; poser();
  return { rendre() { const v = carnets.get(c.i); if (v && v[quoi] > 0) { v[quoi]--; Object.assign(etat, v); poser(); } } };
}
