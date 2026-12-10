# Lot 8 — Tableau de bord financier
- Menu propriétaire uniquement, V2 réelle. Rapport administratif de trésorerie en lecture seule, sans OTR, sans modification des caisses, stocks ou documents.
- Période inclusive de 366 jours maximum ; filtre toutes entités ou entité. Les mouvements confirmés sont analysés par date effective ; le solde actuel est distinct du solde de fin de période.
- Les entrées et sorties du périmètre sont les flux qui franchissent sa frontière. Un transfert entre deux de ses caisses n'est ni une entrée ni une sortie consolidée. Les prêts internes restent visibles en volume et en dette ; leur remboursement ne crée pas de trésorerie globale.
- Dépenses brutes et restitutions séparées ; prêts/avances accordés et remboursés pendant la période, restant à récupérer et à rembourser à la clôture. Ces créances et dettes ne sont pas du disponible. Les entrées ne sont pas assimilées au chiffre d'affaires.
- Évolution journalière, détail par entité, dernière constatation de chaque caisse (indépendante de la période). Les écarts passés ne sont pas additionnés et ne modifient pas automatiquement les soldes.
- PDF paginé et vrai fichier XLSX multi-feuilles, export de l'instantané présenté. Les données de texte Excel sont des chaînes, pas des formules.
- Migration additive 20261210150000_admin_cash_report.sql : agrégats serveur et contrôle owner, sans limite de lignes du journal. Les tests Vitest ne valident pas le SQL réel ; exécuter le script de vérification transactionnel après migration. Ne pas assimiler le résultat à un bilan comptable ou fiscal.
