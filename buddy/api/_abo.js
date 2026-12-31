// Buddy+ : réglages de l'offre et laissez-passer signé. Aucune clé dans ce fichier, tout vient des variables Vercel :
//   STRIPE_SECRET_KEY                                      clé secrète Stripe (sk_test_… pour essayer, sk_live_… pour encaisser)
//   BUDDY_EDITEUR, BUDDY_ADRESSE, BUDDY_SIREN,             mentions légales : sans elles, les vrais paiements restent éteints
//   BUDDY_MAIL, BUDDY_MEDIATEUR
import { createHmac, timingSafeEqual } from 'node:crypto';

export const OFFRE = { essai: 3, mois: 499, an: 2999, renoncer: 14 };

const env = (k) => String(process.env[k] || '').trim();
export const cle = () => env('STRIPE_SECRET_KEY');
export function legal() {
  const l = { editeur: env('BUDDY_EDITEUR'), adresse: env('BUDDY_ADRESSE'), siren: env('BUDDY_SIREN'), mail: env('BUDDY_MAIL'), mediateur: env('BUDDY_MEDIATEUR') };
  return { ...l, ok: Object.values(l).every(Boolean) };
}
// off : pas d'abonnement, tout est ouvert · test : cartes de test · live : vrais paiements
export function mode() {
  if (/^(sk|rk)_test_/.test(cle())) return 'test';
  if (/^(sk|rk)_live_/.test(cle())) return legal().ok ? 'live' : 'off';
  return 'off';
}

const b64 = (x) => Buffer.from(x).toString('base64url');
const sceau = (t) => createHmac('sha256', createHmac('sha256', cle()).update('buddy-plus-v1').digest()).update(t).digest('base64url');
export const signer = (o) => { const t = b64(JSON.stringify(o)); return t + '.' + sceau(t); };
export function lire(j) {
  const [t, s] = String(j || '').split('.');
  if (!t || !s || !cle()) return null;
  const a = Buffer.from(s), b = Buffer.from(sceau(t));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { return JSON.parse(Buffer.from(t, 'base64url').toString()); } catch { return null; }
}
// Les fonctions qui coûtent (IA, voix) : réservées à Buddy+ dès que les vrais paiements sont allumés
export function abonne(req) {
  if (mode() === 'off') return false;
  const p = lire(req.headers['x-buddy-plus']);
  return !!(p && p.c && p.x > Date.now() / 1000);
}
export const autorise = (req) => mode() !== 'live' || abonne(req);
