# Lot 3B — export Word des pro forma
- Export local .docx éditable (texte, tableaux, images intégrées), depuis le même brouillon que le PDF.
- En-tête et pied de page propres à l'entité, avec coordonnées, partenaire, référence, date et pagination Word.
- Les coordonnées du pied Word sont précédées de libellés de contact plutôt que des pictogrammes PDF.
- Le tableau répète ses titres, évite de couper les lignes et demande à Word de garder le dernier article, les totaux et la signature ensemble. Word décide de la pagination selon les polices, marges et modifications du document ; contrôler avant impression.
- Les montants exportés sont des valeurs éditables, pas des formules Word. Recalculer dans SIME après une modification de prix/quantité.
- fflate 0.8.3, déjà présent dans le verrouillage des dépendances via jsPDF, est déclaré directement.
- Aucune migration, aucun appel Supabase, aucune modification du PDF ni de la V1.
- Vérification : build avec VITE_ADMIN_V2_ENABLED=true et VITE_ADMIN_DEMO=true, tests unitaires, ouverture du .docx dans Word sur le poste utilisateur.
