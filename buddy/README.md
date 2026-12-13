# Buddy — version 0.1

Appli web installable (PWA). Buddy planifie ta journée, vérifie tes preuves photo, parle et t'écoute.

## Mettre en ligne (Vercel)
1. Crée un dépôt GitHub **buddy** et dépose-y TOUS les fichiers de ce dossier à la racine
   (index.html doit être directement à la racine, pas dans un sous-dossier).
2. Sur vercel.com : Add New → Project → importe le dépôt **buddy** → Deploy (aucun réglage à changer).
3. Dans le projet Vercel : Settings → Environment Variables → ajoute
   `ANTHROPIC_API_KEY` = ta clé API Anthropic (console.anthropic.com).
   Optionnel : `BUDDY_MODEL` (par défaut `claude-haiku-5-5`).
4. Deployments → Redeploy pour prendre la clé en compte.
5. Dans Settings → Deployment Protection, désactive « Vercel Authentication »,
   sinon les appels à l'IA sont bloqués.

## Installer sur iPhone
Ouvre l'adresse Vercel dans **Safari** → bouton Partager → **Sur l'écran d'accueil**.
Buddy s'ouvre alors en plein écran comme une vraie appli, avec le micro et la voix.

## Fichiers
- `index.html` — toute l'appli
- `api/buddy.js` — relais vers l'IA (la clé ne quitte jamais le serveur)
- `manifest.webmanifest`, `sw.js`, icônes — installation sur l'écran d'accueil
