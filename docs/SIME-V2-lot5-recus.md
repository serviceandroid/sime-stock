# Lot 5 — Reçus administratifs
- Menu Reçus, réservé aux owners actifs après activation V2 en mode réel.
- Identités permanentes préremplies ; personnalisation facultative par document.
- Montant FCFA entier, conversion en lettres, client, date, motif, mode, référence de paiement et réceptionnaire.
- PDF et DOCX : brouillon avant enregistrement, mention paiement reçu uniquement après confirmation d'un paiement effectif. Le PDF est contrôlé avant émission (une seule page).
- Les reçus émis sont immuables ; annulation motivée et tracée, sans suppression, sans remboursement ni effet sur stock ou caisse. Réexport interdit après annulation détectée. Un brouillon non émis n'est pas enregistré dans l'historique.
- Nouvelle migration additive `20261210110000_admin_receipts.sql`. À valider sur base de test ; les tests unitaires simulent Supabase et ne vérifient pas les RLS sur la base réelle. Aucun OTR.
- Correction du contraste hover sur les boutons des entités.
