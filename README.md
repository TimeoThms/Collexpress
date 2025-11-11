# Colloscope en ligne
## I. Utilisation
### A. Visionnage en ligne
Sélectionner un nom pour visionner les colles à venir. La sélection sera stockée coté client pour la prochaine connexion.
### B. Téléchargement du calendrier ICS
Vous pouvez télécharger le planning de colles au [format .ICS](https://fr.wikipedia.org/wiki/ICalendar). C'est un format de fichier standard supporté par de nombreuses applications de calendrier.
Vous pouvez par exemple [l'ajouter à Google Calendar](https://support.google.com/calendar/answer/37118).
## II. Avertissement
Il pourrait y avoir des erreurs dans le report des sessions de colle vers la base de donnée, pensez à vérifier rapidement lors de la première utilisation qu'il n'y a pas d'erreur. **La base de données ne contient pas les colles de français**.
## III. Spécifications techniques
### A. Structure de la base de données
La base de données est à placer dans `/backend`. Elle nécessite la structure suivante :
```Table: students
-------------------------------
student_id   | INTEGER | PRIMARY KEY
full_name    | TEXT    | NOT NULL
group_id     | INTEGER | (référence implicite à un groupe si nécessaire)

Table: colles
-------------------------------
colle_id     | TEXT    | PRIMARY KEY
subject      | TEXT    | NOT NULL
teacher      | TEXT
room         | TEXT
day_of_week  | INTEGER | 1 = lundi, … 6 = samedi
time         | TEXT    | format HH:MM:SS

Table: sessions
-------------------------------
week         | TEXT    | format YYYY-MM-DD (date du lundi)
group_id     | INTEGER | référence au groupe
colle1       | TEXT    | référence à colles.colle_id
colle2       | TEXT    | référence à colles.colle_id
colle3       | TEXT    | référence à colles.colle_id
```
### B. Extracteur de données depuis un PDF
`utils/pdf_to_db` permet de générer une base de données depuis un colloscope au format PDF. Le script pourrait ne pas fonctionner si le format du colloscope venait à changer.
Librairies requises : `re, camelot, sqlite3`