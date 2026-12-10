# Lot 6 — Bordereaux de livraison
- Menu Bordereaux de livraison : owner actif, V2 activée.
- Identités permanentes des entités, personnalisation facultative par document.
- Référence BL automatique, destinataire, date, adresse, référence liée, désignations, unités, quantités et observations.
- Sélection du catalogue en lecture seule ou saisie manuelle, sans prix.
- PDF A4 et Word modifiable, espaces signature/cachet de remise et de réception (signature manuscrite sur le document ; pas de signature électronique intégrée).
- Émission unique, historique partagé en mode réel, contenu immuable, confirmation de livraison, annulation motivée et tracée, sans suppression.
- Aucun mouvement automatique de stock ou de caisse ; aucune connexion OTR.
- Migration additive : `20261210120000_admin_deliveries.sql`, après les migrations administratives précédentes. Tester avant mise en service ; les tests unitaires simulent Supabase et ne constituent pas une vérification des politiques RLS sur la base réelle.
- Vérification PDF multipage : lignes d’articles sur la dernière page avec les signatures.
