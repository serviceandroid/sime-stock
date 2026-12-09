# SIME Gestion 2.0 — Lot 1 (socle des entités)

Base : V1 2d3540a. Le module est masqué par défaut.
Aucune modification de la V1, de ses données ou de ses permissions SQL.
La migration ajoute uniquement public.admin_entities et les permissions associées.
Pas de connexion OTR. Pas d'émission de document ni de mouvements de stock.

## Test hors production, sans Docker
1. Créer un projet Supabase de test séparé, contenant le schéma de référence V1 (dont private.has_role, private.set_updated_at et profiles) et des comptes de test.
2. Ne pas utiliser les clés ou l'URL de production dans .env.local pour cette validation.
3. Dans le SQL Editor du projet de test seulement, appliquer le contenu de supabase/migrations/20261209120000_admin_entities.sql.
4. Ajouter VITE_ADMIN_V2_ENABLED=true dans .env.local de test, lancer npm run dev.
5. Avec un owner actif, vérifier le menu, les quatre entités, la création, la personnalisation, l'aperçu, la persistance après rechargement et la désactivation.
6. Avec un manager actif, un owner inactif et anon, vérifier que le menu est absent et que l'accès direct à la table est refusé ou ne renvoie aucune ligne. Vérifier aussi que la suppression est interdite.
7. Vérifier le stock et le catalogue public inchangés.
8. Aucun déploiement ni migration de production avant sauvegarde vérifiée et validation des tests.

Les logos sont rasterisés, limités à 500 Kio à l'import et 2000 x 2000 pixels.
Les textes et les logos d'origine restent à renseigner. Aucun identifiant juridique n'est présumé.
Les signatures enregistrées, les droits par entité, seuils de validation, historique administratif, facturation PDF/DOCX et caisse seront traités dans les lots suivants.
