# SIME Gestion V2.1 - Factures
- Menu Documents > Factures, disponible avec V2 pour owner et manager actifs.
- Historique des factures séparé des pro forma (table admin_invoices).
- Numéro FAC proposé automatiquement, désactivable avant le premier enregistrement.
- Champ BC (bon de commande) facultatif, 100 caractères sur une seule ligne, affiché sous le numéro dans l'aperçu, le PDF et le DOCX. Recherche par BC et modification après réouverture.
- Identités documentaires existantes, lignes libres ou catalogue, visuels, remises et TVA manuelle, PDF avec pagination et Word éditable.
- Statuts administratifs : Brouillon, Émise, En attente, Payée, Annulée. Les modifications restent possibles, sans suppression ni changement du numéro ou de l'entité après enregistrement. Le statut Payée n'enregistre pas d'encaissement.
- Aucun changement de stock, caisse, pro forma ou coordonnées permanentes. Aucune intégration OTR, aucune garantie de conformité fiscale. Le module est destiné au suivi administratif.
- Appliquer la migration 20261213100000_admin_invoices.sql après les migrations V2.0.1. Exécuter le contrôle SQL joint (rollback).
