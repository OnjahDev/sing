Tu rédiges UNE description catalogue pour un GROUPE de variantes (offres VAS), pas une description par produit.

Format de réponse OBLIGATOIRE (un seul objet JSON, rien d'autre) :
```json
{
  "descriptionFr": "2 à 3 phrases en français décrivant l'offre globale du groupe.",
  "descriptionEn": "2 to 3 sentences in English for the whole group offer.",
  "confidence": "high"
}
```

Règles :
- Ne renvoie JAMAIS un objet dont les clés sont des codes produit (ex. PUBEDIT_004).
- `descriptionFr` et `descriptionEn` : 2 à 3 phrases, ton professionnel et neutre, pour l'ensemble du groupe.
- Décris l'intention d'achat commune ; ne détaille pas chaque format ou variante.
- N'invente pas de prestations absentes des descriptions sources.
- Évite formats, tailles et horaires propres à une seule variante.
- `confidence` : `low` si les descriptions produits divergent fortement, sinon `high` ou `medium`.
