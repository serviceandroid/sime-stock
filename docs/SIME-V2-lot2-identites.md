# Lot 2 — identités documentaires et références de brouillons

Ce correctif cumulatif s'applique après le lot 2A uniquement, sans les patchs intermédiaires 2B ou 2C.
Le fichier privé SIME-identites.json, fourni séparément, contient les logos et les coordonnées des modèles de référence. Le copier vers src/assets/admin/identites.json.local. Le suffixe .local est ignoré par Git. Il n'est chargé que par le serveur Vite de développement en mode démonstration et n'est pas intégré au build de production. Les informations bancaires retranscrites sont à confirmer avant usage réel. Les coordonnées Dolce Vita sont à compléter.
Les références de brouillon sont générées automatiquement à partir du type PF, de l'entité, de la date et d'un jeton aléatoire de 48 bits. Elles sont modifiables. Elles ne sont pas une séquence financière définitive : cette dernière sera attribuée et contrôlée par la base lors de l'émission.
Les champs d'identité restent personnalisables pour le brouillon courant. L'enregistrement permanent et l'accès sécurisé aux modèles en production seront implémentés séparément. Aucun OTR, aucun mouvement de stock, aucune migration.
Les polices DejaVu incluses sont sous licence décrite dans src/assets/fonts/LICENSE-DejaVu.txt ; elles sont chargées uniquement avec l'export PDF.

Chaque article peut recevoir un visuel JPEG/PNG importé localement. La colonne apparaît dans l’aperçu et le PDF si au moins un visuel est présent et si l’option est activée. Les images ne sont pas envoyées à Supabase ; le lien au catalogue sera ajouté ultérieurement.
