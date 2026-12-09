# Spécification de Sécurité Firestore — STOCKFLOW (Phase 0)

## 1. Invariants de données et d'isolation

1. **Isolation multi-entreprises absolue** : Un utilisateur authentifié ne peut lire ou écrire aucune donnée d'une entreprise dont il n'est pas membre actif dans `/businesses/{businessId}/members/{uid}`.
2. **Contrôle des rôles sans élévation de privilèges** : Un utilisateur ne peut jamais s'auto-attribuer le rôle `OWNER` sur une entreprise existante ni modifier ses propres permissions ou son statut `isActive`. Le rôle `OWNER` n'est autorisé à la création du profil que lorsque le document parent `/businesses/{businessId}` est créé dans la même transaction avec `ownerId == request.auth.uid`.
3. **Intégrité des stocks** : La quantité en stock (`quantityOnHand`) d'un produit ne peut jamais devenir négative (`>= 0`). Toute modification de stock doit être accompagnée de manière atomique d'un document immuable dans `stock_movements` (`existsAfter` / `getAfter` ou vérification transactionnelle) portant l'identifiant réel de l'auteur (`userId == request.auth.uid`) et l'horodatage serveur (`request.time`).
4. **Immuabilité de l'historique et de l'audit** : Les collections `stock_movements` et `audit_logs` interdisent strictement toute mise à jour (`update`) et suppression (`delete`).
5. **Verrouillage des inventaires terminés** : Une session `inventory_sessions` passée au statut `COMPLETED` ne peut plus être modifiée ni ses lignes altérées.
6. **Restriction employé sur l'historique** : Un employé non propriétaire ne peut lister que ses propres mouvements (`resource.data.userId == request.auth.uid`).

## 2. Les 12 charges utiles hostiles (« Dirty Dozen »)

1. **Auto-promotion OWNER** : Création de `/users/{uid}` avec `role: "OWNER"` pointant vers un `businessId` appartenant à un autre utilisateur -> `PERMISSION_DENIED`.
2. **Lecture inter-entreprises** : Lecture (`get`/`list`) de `/businesses/autre_biz/products` par un utilisateur authentifié non membre -> `PERMISSION_DENIED`.
3. **Injection de champ fantôme (Shadow Update)** : Mise à jour d'un produit avec un champ non autorisé `isAdminOverride: true` -> `PERMISSION_DENIED`.
4. **Stock négatif** : Création ou mise à jour d'un produit avec `quantityOnHand: -5` -> `PERMISSION_DENIED`.
5. **Modification silencieuse de quantité** : Mise à jour de `quantityOnHand` d'un produit par un employé sans permission `canRecordIn` / `canRecordOut` / `canRunInventory` -> `PERMISSION_DENIED`.
6. **Suppression d'un mouvement validé** : Requête `delete` sur `/businesses/{biz}/stock_movements/{id}` même par le propriétaire -> `PERMISSION_DENIED`.
7. **Falsification d'auteur** : Création d'un mouvement de stock avec `userId: "autre_utilisateur"` différent de `request.auth.uid` -> `PERMISSION_DENIED`.
8. **Falsification d'horodatage** : Création d'un document avec `createdAt` client différent de `request.time` -> `PERMISSION_DENIED`.
9. **E-mail non vérifié** : Écriture sur une collection protégée avec `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
10. **Réclamation d'invitation volée** : Tentative de création de `/users/{uid}` en utilisant une invitation destinée à un autre e-mail -> `PERMISSION_DENIED`.
11. **Modification d'inventaire clôturé** : Requête `update` sur une session `inventory_sessions` dont `status == "COMPLETED"` -> `PERMISSION_DENIED`.
12. **Empoisonnement d'identifiant (ID Poisoning)** : Tentative d'écriture sur un document avec un ID dépassant 128 caractères ou contenant des caractères spéciaux (`../admin`) -> `PERMISSION_DENIED`.
