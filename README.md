# STOCKFLOW — Logiciel de gestion de stock

Application Web & Mobile responsive (PWA) destinée aux commerces, boutiques, dépôts et magasins souhaitant numériser le suivi de leurs marchandises.

## Architecture technique

- **Frontend** : React 19, TypeScript, Tailwind CSS v4, React Hook Form + Zod, Lucide Icons.
- **PWA** : `vite-plugin-pwa`, manifeste Web App complet, service worker auto-updatable et prompt d'installation intégré (`PWAInstallButton`).
- **Base de données & Authentification** : Firebase Firestore + Firebase Authentication avec isolation stricte par entreprise (`/businesses/{businessId}/...`) et contrôle d'accès par rôle (`OWNER` / `EMPLOYEE`) via `firestore.rules`.
- **Typographie & Identité visuelle** : `Space Grotesk` (titres et chiffres clés), `DM Sans` (interface et formulaires), `IBM Plex Mono` (SKU, codes-barres, quantités tabulaires), palette `#172B4D`, `#3267D6`, `#F8F9FC`, `#15966B`, `#E89A35`, `#D94A4A`.

## Structure modulaire

```text
src/
├── components/
│   ├── auth/          # Connexion (Google + E-mail), accueil commerce, invitations
│   ├── layout/        # AppShell responsive (Desktop, Tablette, Mobile thumb-zone)
│   ├── ui/            # Primitives UI, statuts sans pilules, modales, PWA, hors-ligne
│   └── ErrorBoundary.tsx
├── hooks/
│   ├── useAuth.tsx
│   ├── useOnlineStatus.ts
│   └── usePWAInstall.ts
├── lib/
│   ├── firebase.ts    # SDK Firebase + handleFirestoreError + testConnection
│   ├── format.ts      # Devises (FCFA XOF), dates locales, exports CSV / Excel / PDF
│   ├── stockMath.ts   # Calculs purs de stock, écarts d'inventaire, KPIs et RBAC
│   └── validation.ts  # Schémas Zod synchronisés avec firebase-blueprint.json
├── pages/             # 11 écrans métier (Tableau de bord → Paramètres)
├── services/
│   └── firestoreService.ts # Opérations atomiques (runTransaction / writeBatch)
└── types/
    └── stockflow.ts
```

## Démarrage et maintenance

1. **Installation** : `npm install`
2. **Développement** : `npm run dev` (port `3000`)
3. **Vérification TypeScript** : `npm run lint`
4. **Tests automatisés** : `npm test`
5. **Audit des règles Firestore** : `npx eslint firestore.rules`
6. **Build de production** : `npm run build`

### Remarque sur l'authentification E-mail / Mot de passe

La connexion Google fonctionne immédiatement après le provisionnement Firebase. Si vous souhaitez également activer la connexion par adresse e-mail et mot de passe, activez le fournisseur **E-mail/Mot de passe** dans la console Firebase (`Authentication > Sign-in method`).

### Revue des règles de sécurité

Les règles déployées dans `firestore.rules` isolent strictement chaque commerce par `businessId`, interdisent les stocks négatifs ainsi que la suppression/modification des mouvements validés (`stock_movements`) et du journal d'audit (`audit_logs`). Il est recommandé de revoir régulièrement `firestore.rules` et `security_spec.md` avant toute ouverture à grande échelle.
