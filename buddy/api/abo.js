// L'abonnement Buddy+. Stripe est la seule base de données : on n'enregistre rien ailleurs.
import { OFFRE, cle, legal, lire, mode, signer } from './_abo.js';

const STRIPE = process.env.STRIPE_API_BASE || 'https://api.stripe.com';
const VERSION = '2025-03-31.basil';
class Erreur extends Error { constructor(code, statut = 400) { super(code); this.code = code; this.statut = statut; } }

const plat = (o, p = '', out = []) => {
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const n = p ? `${p}[${k}]` : k;
    if (typeof v === 'object') plat(v, n, out); else out.push([n, String(v)]);
  }
  return out;
};
async function stripe(methode, chemin, corps, idem) {
  const q = corps ? new URLSearchParams(plat(corps)).toString() : '';
  const h = { authorization: 'Bearer ' + cle(), 'stripe-version': VERSION };
  if (idem) h['idempotency-key'] = idem;
  let url = `${STRIPE}/v1/${chemin}`, body;
  if (methode === 'POST') { h['content-type'] = 'application/x-www-form-urlencoded'; body = q; } else if (q) url += '?' + q;
  let r;
  try { r = await fetch(url, { method: methode, headers: h, body }); } catch { throw new Erreur('reseau', 502); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j.error || {};
    console.error('stripe', chemin.split('/')[0], r.status, e.type, e.code, e.param);
    if (r.status === 401) throw new Erreur('cle', 500);
    if (r.status === 404 || e.code === 'resource_missing') throw new Erreur('introuvable', 404);
    throw new Erreur('stripe', 502);
  }
  return j;
}

/* ---------- lire un abonnement ---------- */
const periode = (s) => { const i = ((s.items || {}).data || [])[0] || {}; return { fin: i.current_period_end || s.current_period_end || s.trial_end || 0, debut: i.current_period_start || s.current_period_start || s.start_date || 0 }; };
const VIVANT = ['trialing', 'active', 'past_due'];
function etat(s) {
  const now = Date.now() / 1000, p = periode(s), i = ((s.items || {}).data || [])[0] || {}, prix = i.price || {};
  // paiement refusé : trois jours pour changer de carte, puis retour à la version gratuite
  const actif = s.status === 'past_due' ? now < p.debut + 3 * 86400 : VIVANT.includes(s.status);
  const fin = s.cancel_at || p.fin;
  return { actif, essai: s.status === 'trialing', souci: s.status === 'past_due', arret: !!(s.cancel_at_period_end || s.cancel_at), fin, debut: s.start_date || s.created, plan: (prix.recurring || {}).interval === 'year' ? 'an' : 'mois', prix: prix.unit_amount || 0, etat: s.status };
}
const abos = async (c) => ((await stripe('GET', 'subscriptions', { customer: c, status: 'all', limit: 10 })).data || []).sort((a, b) => (VIVANT.includes(b.status) - VIVANT.includes(a.status)) || b.created - a.created);
// l'état + un laissez-passer neuf, valable trois jours (renouvelé à chaque ouverture de l'app)
function reponse(client, s) {
  const e = s ? etat(s) : { actif: false, etat: 'aucun' }, now = Math.floor(Date.now() / 1000);
  const x = e.actif ? Math.min(now + 3 * 86400, (e.fin || now) + (e.arret ? 0 : 2 * 86400)) : 0;
  return { ...e, jeton: signer({ c: client, x }) };
}
const client = (jeton) => { const p = lire(jeton); if (!p || !/^cus_/.test(p.c || '')) throw new Erreur('jeton', 401); return p.c; };
const site = (req) => { const h = String(req.headers['x-forwarded-host'] || req.headers.host || ''); return `${/^(localhost|127\.)/.test(h) ? 'http' : 'https'}://${h}`; };
const euros = (c) => (c / 100).toFixed(2).replace('.', ',') + ' €';

// un seul produit « Buddy+ » dans le compte Stripe, créé à la première vente
let prod = '';
async function produit() {
  if (prod) return prod;
  try { prod = (await stripe('GET', 'products/buddy_plus')).id; }
  catch (e) { if (e.code !== 'introuvable') throw e; prod = (await stripe('POST', 'products', { id: 'buddy_plus', name: 'Buddy+' }, 'produit-buddy-plus')).id; }
  return prod;
}

/* ---------- actions ---------- */
const essais = new Map();
const A = {
  async payer({ plan, jeton }, req) {
    const an = plan === 'an', p = jeton ? lire(jeton) : null;
    let deja = [];
    if (p && /^cus_/.test(p.c || '')) { deja = await abos(p.c).catch(() => []); if (deja[0] && etat(deja[0]).actif) return { deja: true, ...reponse(p.c, deja[0]) }; }
    const neuf = !deja.length, tarif = `${euros(an ? OFFRE.an : OFFRE.mois)} par ${an ? 'an' : 'mois'}`;
    const s = await stripe('POST', 'checkout/sessions', {
      mode: 'subscription', locale: 'fr', payment_method_collection: 'always', allow_promotion_codes: true,
      customer: neuf ? undefined : p.c,
      line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: an ? OFFRE.an : OFFRE.mois, recurring: { interval: an ? 'year' : 'month' }, product: await produit() } }],
      subscription_data: { description: 'Buddy+', trial_period_days: neuf ? OFFRE.essai : undefined, trial_settings: neuf ? { end_behavior: { missing_payment_method: 'cancel' } } : undefined, metadata: { app: 'buddy' } },
      custom_text: { submit: { message: `${neuf ? `${OFFRE.essai} jours gratuits, puis ${tarif}` : tarif}, reconduit automatiquement. Commande avec obligation de paiement. Tu résilies quand tu veux dans Buddy, Réglages, Mon abonnement.` } },
      success_url: `${site(req)}/?plus=ok`, cancel_url: `${site(req)}/?plus=non`
    });
    return { url: s.url, sid: s.id };
  },
  async suivi({ sid }) {
    if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(String(sid || ''))) throw new Erreur('session');
    const s = await stripe('GET', 'checkout/sessions/' + sid, { expand: ['subscription'] });
    if (s.status !== 'complete' || !s.subscription) return { attente: true, etat: s.status };
    const c = typeof s.customer === 'string' ? s.customer : s.customer.id;
    return reponse(c, typeof s.subscription === 'string' ? (await abos(c))[0] : s.subscription);
  },
  async statut({ jeton }) { const c = client(jeton); return reponse(c, (await abos(c))[0]); },
  async resilier({ jeton }) {
    const c = client(jeton), s = (await abos(c))[0];
    if (!s || !VIVANT.includes(s.status)) return reponse(c, s);
    return reponse(c, await stripe('POST', 'subscriptions/' + s.id, { cancel_at_period_end: true }));
  },
  async reprendre({ jeton }) {
    const c = client(jeton), s = (await abos(c))[0];
    if (!s || !VIVANT.includes(s.status)) throw new Erreur('fini', 409);
    return reponse(c, await stripe('POST', 'subscriptions/' + s.id, { cancel_at_period_end: false }));
  },
  // droit de rétractation : 14 jours après l'inscription, arrêt immédiat et tout ce qui a été payé est remboursé
  async renoncer({ jeton }) {
    const c = client(jeton), s = (await abos(c))[0];
    if (!s) throw new Erreur('introuvable', 404);
    if (Date.now() / 1000 > (s.start_date || s.created) + OFFRE.renoncer * 86400) throw new Erreur('delai', 409);
    if (s.status !== 'canceled') await stripe('DELETE', 'subscriptions/' + s.id);
    const f = await stripe('GET', 'invoices', { subscription: s.id, status: 'paid', limit: 5, expand: ['data.payments'] });
    let rendu = 0;
    for (const i of f.data || []) {
      if (!i.amount_paid) continue;
      const pi = i.payment_intent || (((i.payments || {}).data || []).map((x) => (x.payment || {}).payment_intent).find(Boolean));
      if (!pi) throw new Erreur('remboursement', 502);
      const r = await stripe('POST', 'refunds', { payment_intent: typeof pi === 'string' ? pi : pi.id, reason: 'requested_by_customer' }, 'renoncer-' + i.id);
      rendu += r.amount || i.amount_paid;
    }
    return { ...reponse(c, { ...s, status: 'canceled' }), rendu };
  },
  async portail({ jeton }, req) {
    const c = client(jeton);
    const conf = await stripe('GET', 'billing_portal/configurations', { active: true, limit: 20 });
    let k = (conf.data || []).find((x) => (x.metadata || {}).app === 'buddy');
    if (!k) k = await stripe('POST', 'billing_portal/configurations', { business_profile: { headline: 'Buddy+' }, features: { invoice_history: { enabled: true }, payment_method_update: { enabled: true }, subscription_cancel: { enabled: true, mode: 'at_period_end' }, customer_update: { enabled: true, allowed_updates: ['email'] } }, metadata: { app: 'buddy' } });
    return { url: (await stripe('POST', 'billing_portal/sessions', { customer: c, configuration: k.id, return_url: `${site(req)}/?plus=retour`, locale: 'fr' })).url };
  },
  // nouveau téléphone : l'e-mail du paiement et les 4 derniers chiffres de la carte
  async retrouver({ mail, fin4 }, req) {
    const brut = String(mail || '').trim(), m = brut.toLowerCase(), q = String(fin4 || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(m) || !/^\d{4}$/.test(q)) throw new Erreur('champs');
    // six essais par dix minutes, par connexion et par e-mail : on ne devine pas une carte en rafale
    const t = Date.now(), ks = ['ip ' + (String(req.headers['x-forwarded-for'] || '').split(',')[0] || '?'), 'm ' + m], vus = (k) => (essais.get(k) || []).filter((x) => t - x < 6e5);
    if (ks.some((k) => vus(k).length >= 6)) throw new Erreur('doucement', 429);
    for (const k of ks) essais.set(k, [...vus(k), t]);
    // Stripe distingue les majuscules dans les e-mails
    const liste = [];
    for (const e of new Set([m, brut])) liste.push(...((await stripe('GET', 'customers', { email: e, limit: 10 })).data || []));
    for (const c of liste) {
      const s = (await abos(c.id)).find((x) => VIVANT.includes(x.status));
      if (!s) continue;
      const pm = await stripe('GET', 'payment_methods', { customer: c.id, limit: 10 });
      if ((pm.data || []).some((x) => x.card && x.card.last4 === q)) return reponse(c.id, s);
    }
    throw new Erreur('introuvable', 404);
  }
};

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const m = mode();
  if (req.method === 'GET') { const { ok, ...l } = legal(); return res.status(200).json({ mode: m, ...OFFRE, legal: l }); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'methode' });
  if (m === 'off') return res.status(503).json({ error: 'off' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b && typeof b === 'object' ? b : {};
  if (!Object.hasOwn(A, b.action)) return res.status(400).json({ error: 'action' });
  try { return res.status(200).json(await A[b.action](b, req)); }
  catch (e) { if (!(e instanceof Erreur)) console.error('abo', b.action, e && e.message); return res.status(e.statut || 500).json({ error: e.code || 'interne' }); }
}
