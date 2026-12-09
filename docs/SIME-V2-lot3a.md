# Lot 3A — Historique de démonstration et catalogue
À appliquer après le lot 2 final (commit utilisateur e63ba68).
- En mode démonstration, enregistrement facultatif de pro forma valides dans le stockage local du navigateur, séparé par identifiant de compte. Les documents sont des instantanés : identité, visuels, prix, conditions, statut. Réouverture et mise à jour par référence ; une nouvelle pro forma crée une nouvelle référence.
- Statuts de test : Brouillon, Envoyée, En attente, Acceptée, Refusée, Annulée. Un statut ne déclenche jamais un paiement ni un mouvement de stock.
- Recherche sur la vue catalogue V1 existante, en lecture seule, sur demande. Les variantes, prix, unités et visuels existants sont repris dans le brouillon, modifiables. En cas de prix ou photo manquants, saisie manuelle possible.
- Les données de test ne sont ni synchronisées ni sauvegardées par Supabase. Le navigateur peut effacer son stockage ; le quota local peut limiter les documents avec beaucoup de photos. Ne pas saisir de données clients réelles. Le stockage local n'est pas une protection cryptographique.
- Aucun changement SQL, aucun OTR, aucune migration, pas de modification des stocks.
- À venir : historique durable partagé avec accès sécurisé, numérotation à l'émission, statuts personnalisables, export Word et documents finaux (hors mode test).
