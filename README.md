# 🦎 Jurassic Feed

Application de suivi d'animaux pensée pour le smartphone : escargots, araignées, serpents, isopodes, mantes, scorpions, phasmes, lézards, amphibiens, mais aussi chiens, chats, oiseaux et rongeurs.

- 📱 **Télécharger l'APK Android (dernière version) : https://github.com/MycsLeLapHein/jurassic-feed/releases/download/latest/jurassic-feed.apk**
- 🌐 **Version web (PWA) : https://mycslelaphein.github.io/jurassic-feed/**

## Fonctions

- **Fiches animaux** : espèce, sexe, naissance, origine, acquisition, photo, habitat, matériel
- **Journal** : repas, eau, mues, poids, taille, nettoyage, santé, reproduction, température et humidité
- **Adaptée à chaque animal** : mue, ponte et éclosion pour les exotiques et les oiseaux ; chaleurs, gestation, mise bas et sevrage pour les mammifères (chiens, chats, rongeurs, lapins…)
- **Fiches d'élevage** conseillées par catégorie, toutes modifiables
- **Suivi vétérinaire** : motif, diagnostic, médicaments, prix, vétérinaire, prochain rendez-vous et total des frais par animal
- **Rappels & notifications** : tous les X jours ou certains jours de la semaine, plus les événements d'Agenda et rendez-vous vétérinaires, avec **6 sons de notification au choix**
- **Agenda** des mues, pontes, éclosions, mises bas, rendez-vous et événements planifiés
- **Généalogie** et lignées
- **Courbes et statistiques** : poids, taille, température, humidité, frais vétérinaires
- **Thème** sombre ou clair

## Installation sur téléphone

### Application Android (APK — recommandé)

1. Télécharge le fichier **[jurassic-feed.apk](https://github.com/MycsLeLapHein/jurassic-feed/releases/download/latest/jurassic-feed.apk)** depuis ton téléphone (ou via la page **[Releases](https://github.com/MycsLeLapHein/jurassic-feed/releases/tag/latest)**).
2. Ouvre le fichier téléchargé et autorise l'installation depuis cette source si Android le demande.
3. L'application s'installe comme une vraie appli Android, fonctionne hors connexion et gère les notifications natives ainsi que les mises à jour directement dans l'appli.

### Version web (PWA)

Ouvre le lien web dans Chrome (Android), puis menu ⋮ → **Installer l'application**. Elle fonctionne également hors connexion avec son icône sur l'écran d'accueil.

## Notifications et sons

Active les rappels dans **Réglages → Notifications** et choisis l'heure souhaitée :

- **Rappels fiables même appli fermée** : inclut les tâches animaux (à faire ou en retard), les événements d'Agenda et les rendez-vous vétérinaires.
- **6 sons de notification intégrés** (+ le son par défaut du téléphone), avec écoute en direct avant de choisir :
  - Goutte d'eau
  - Carillon doux
  - Criquet
  - Écho jungle
  - Cristal
  - Tambour zen
- **Contrôle rapide** : affichage du prochain rappel programmé (date et heure) et bouton **« Autoriser en arrière-plan (batterie Android) »** pour éviter que l'économiseur de batterie ne retarde les alarmes.

## Tes données & sauvegardes

- **Hors connexion** : tes données sont enregistrées directement sur ton appareil.
- **Synchronisation cloud (Firebase)** : avec la connexion Google, ton suivi est synchronisé automatiquement entre tes appareils (web et APK). Chaque compte ne peut accéder qu'à ses propres données.
- **Sauvegarde locale** : depuis **Réglages → Sauvegarde**, le fichier `jurassic-feed-sauvegarde-AAAA-MM-JJ.json` est enregistré directement dans le dossier **Téléchargements** de ton téléphone et peut être restauré à tout moment.

## Mises à jour

- **Mises à jour automatiques (OTA)** : les nouveautés de l'interface se téléchargent et s'appliquent automatiquement dans l'application Android, sans rien désinstaller et sans perte de données.
- **Mise à jour de l'APK** : lorsqu'une nouvelle version native est publiée, tu peux la lancer en un clic depuis **Réglages → Application → Vérifier les mises à jour** (ou en installant le dernier APK par-dessus l'ancien, les données sont conservées).

## Technique

- Interface autonome en HTML / CSS / JavaScript pur (compatible PWA)
- Packaging Android via **Capacitor** (notifications locales natives, 6 fichiers audio `.wav` intégrés, sauvegarde native dans `Téléchargements`, mise à jour OTA et APK intégrée)
- Synchronisation **Firebase** (authentification Google native et Cloud Firestore)
- Compilation et signature privée de l'APK Release via **GitHub Actions** et **GitHub Secrets** (aucune clé de signature dans le dépôt public, sans Google Play)

## Licence

Projet personnel, tous droits réservés. Contacte le propriétaire du dépôt pour toute réutilisation.
