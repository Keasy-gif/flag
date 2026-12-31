// Les phrases que Buddy dit toujours pareil. Elles sont fabriquées une seule fois, puis servies à tout le monde depuis le cache de Vercel.
// La même liste existe dans index.html (fonction fixe) : les deux doivent rester identiques.
const dest = ['Versailles', 'Reims', 'Lille', 'Lyon', 'Kamakura', 'Hakone', 'Mont Fuji', 'Kyoto', 'Princeton', 'Hudson Valley', 'Philadelphie', 'Boston'];
export const PHRASES = [
  'Oh. Salut. Moi c’est Buddy. Et toi ?', 'Ta première mission. On commence par quoi ?', 'Bienvenue dans Buddy plus. Tout est ouvert.',
  'Bonne nuit.', 'Dors bien. Je veille sur toi.', 'Debout ! La sieste est finie.', 'Debout ! Sieste terminée.',
  'Cinq minutes. Juste ça.', 'Bonne lecture. Je ne te dérange pas.', 'Lecture terminée. Bravo.',
  'Pause. Le parc est à nous.', 'Pause. Profite du soleil, je garde ta place.', 'Pause café. Je garde ta place.', 'La pause est finie. On y retourne ?',
  'Décollage. Mode avion activé.', 'Terminus. Bravo.', 'Stylos posés. On rend la copie.',
  'Validé. Tu m’impressionnes.', 'Mouais. Ça ne prouve rien. Recommence.',
  ...['C’est parti.', 'Repos validé. Profite.', 'Allez, on transpire.', 'Bon appétit.'].map((x) => x + ' Je reviens vers toi à la fin.'),
  ...['Montre-moi ce que t’as fait. Pas de triche.', 'Montre-moi que t’as bien décompressé.', 'Montre-moi la fin de ta séance.', 'Montre-moi que t’as fini.'].map((x) => 'Fini. ' + x),
  ...dest.map((x) => `En voiture. Direction ${x}.`),
  ...[3, 7, 14, 30, 60, 100].map((n) => `${n} jours d’affilée. T’es une machine.`),
  ...Array.from({ length: 39 }, (_, i) => `Niveau ${i + 2} !`)
];
export const empreinte = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
