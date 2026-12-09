# Lot 2A — Pro forma brouillon
Aucune migration supplémentaire. Calculs en FCFA (arrondi par ligne, remise globale puis TVA optionnelle saisie par l'utilisateur). Pas de taux fiscal par défaut, pas d'OTR.
Pour un essai local, dans .env.local ajouter deux variables :
VITE_ADMIN_V2_ENABLED=true
VITE_ADMIN_DEMO=true
Redémarrer npm run dev, se connecter en owner et ouvrir Pro forma. Ce mode utilise quatre identités fictives et ne lit ni n'écrit les données administratives. L'authentification et le stock V1 continuent d'utiliser le projet configuré : ne pas manipuler les stocks de production. Utiliser uniquement des données fictives dans les brouillons.
En mode normal (VITE_ADMIN_DEMO=false), les entités actives de la table admin_entities s'affichent si le lot 1 a été déployé dans une base de test. Ne pas appliquer sa migration en production avant sauvegarde et validation.
Brouillon PDF avec entité, client, titre, articles libres, quantité, prix, remise, TVA facultative, pied et en-tête, pagination et emplacement signature. Pas de sauvegarde du brouillon après fermeture, pas d'émission définitive. Word, images d'articles, stock lié, historique, reçus, signatures enregistrées et droits précis restent à développer.
