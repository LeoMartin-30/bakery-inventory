# Fournil · inventaire par photo

PWA mobile pour l'inventaire des stocks d'une boulangerie : photos en rafale, analyse IA, validation au pouce, export XLSX / CSV.
Même socle que `../hyrox-coach` : Next.js 16 (App Router, `proxy.ts`), Tailwind 4, server actions + zod, Supabase côté serveur (service role, RLS sans policy), Vercel `cdg1`.

## Lancer en local

```bash
npm install
cp .env.example .env.local   # remplir au moins APP_PASSWORD pour tester la connexion
npm run dev                  # http://localhost:3000
```

Sans `APP_PASSWORD`, l'app est ouverte en dev et refuse tout en production (503).

## Vérifier

```bash
npm test && npm run lint && npm run build
```

## Base de données (Supabase)

```bash
supabase login
supabase projects create bakery-inventory --region eu-west-3
supabase link --project-ref <ref>
supabase db push --include-seed     # tables, bucket privé "captures", boulangerie pilote + 40 produits
supabase projects api-keys --project-ref <ref>   # SUPABASE_URL et la clé service_role vont dans .env.local
```

Le seed est idempotent. Ses prix HT sont des ordres de grandeur à remplacer par les vrais tarifs fournisseurs.
Quantités, prix et seuils d'alerte sont exprimés dans l'unité de stock du produit (`kg` ou `unit`).
Un inventaire verrouillé ne peut plus être modifié ni rouvert (triggers en base).

## État

- Étape 1, fondation : faite.
- Étape 2, base de données + seed catalogue : faite.
- Étape 3, service IA : faite (`src/lib/ai/`), testée avec des modèles simulés. Essai réel : `npm run analyze -- photo.jpg shelf_photo`.
- Étape 4, capture hors-ligne : compression WebP/JPEG côté téléphone, file IndexedDB (Dexie), upload direct dans le bucket par URL signée, analyse en arrière-plan (`after()`), bouton « Relancer », cron quotidien de rattrapage.
- Étape 5, validation au pouce + exports : lignes à vérifier en tête, `+`/`−` et crans 10-100 %, verrouillage définitif, export XLSX (3 onglets) et CSV Excel FR.

## Déployer

```bash
bash scripts/vercel-env.sh     # copie les variables de .env.local vers Vercel (noms seulement affichés)
npx vercel deploy --prod
```
