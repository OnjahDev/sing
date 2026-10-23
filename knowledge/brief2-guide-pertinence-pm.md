# Brief 2 — comment vérifier la pertinence de la veille presse

Guide non technique, pour juger par vous-même si la veille presse automatique fait du bon travail. Exemple concret : le test mené sur les 20 premiers exposants de **Rétromobile 2027**.

---

## 1. C'est quoi le « Brief 2 » ?

Pour chaque exposant, le commercial reçoit un brief. Le **Brief 2** en est la partie « actualités » : le système va chercher tout seul sur le web les **news récentes et utiles** sur l'entreprise (nouveau produit, rachat, partenariat, ouverture, distinction, changement de direction…), pour donner au commercial un sujet d'accroche concret avant son rendez-vous.

Objectif : du **vrai, du récent, et qui parle vraiment de l'exposant**. Mieux vaut ne rien afficher que d'afficher une fausse info ou une actu hors sujet.

---

## 2. Comment le système choisit les articles (en 3 étapes)

Imagine un entonnoir. On part large, puis on filtre pour ne garder que le solide.

```
   Recherche web          Vérification            Pertinence
  (on ratisse large)   (on contrôle le réel)   (on juge l'utilité)
        🔎                     ✅                      ⭐
   ~45 résultats     →    le lien s'ouvre,      →   l'article parle
   par entreprise         a une vraie date          VRAIMENT de
                          de moins d'1 an,          l'exposant ET
                          et cite l'exposant        c'est exploitable
                                                    commercialement
```

1. **Recherche** : le système interroge le web (et la presse spécialisée du secteur) avec le nom de l'exposant. Il ramène beaucoup de candidats, dont du bruit.
2. **Vérification** (automatique, factuelle) : on ne garde que les pages qui s'ouvrent vraiment, qui ont une **date de publication réelle datant de moins d'un an**, et où le **nom de l'exposant apparaît** réellement.
3. **Pertinence** (jugée par l'IA) : parmi les survivants, on ne garde que ceux qui parlent **principalement de l'exposant** et qui sont un **signal commercial** (pas une actu générique du secteur).

Au bout, sur ~45 candidats de départ, il en reste en général **0 à 3** par entreprise. C'est **normal et voulu** : le système est sélectif pour protéger la qualité du brief.

---

## 3. Garanties importantes (à retenir)

- **Les dates sont réelles.** La date affichée est toujours **lue sur la page de l'article** (ou fournie par le moteur de recherche), **jamais inventée** par l'IA.
- **Rien de plus vieux qu'un an.** Une actu de plus de 365 jours est écartée, même si elle est intéressante.
- **Pas d'invention.** Si le système ne trouve rien de fiable, il l'assume (« peu de signaux publics ») plutôt que de remplir avec du faux.

---

## 4. Ce que le test Rétromobile 2027 a montré

On a fait tourner les 20 premiers exposants. Trois cas de figure ressortent :

**a) Les marques connues → ça marche bien.**
Exemple **Audi**, **Volvo**, **MG** : le système trouve plusieurs vraies actus (nouveaux modèles, partenariats…) et en retient 3.

**b) Les filiales françaises de grands groupes → ça marche grâce à la presse spécialisée.**
Exemple **Toyota France** : au début, le système ne trouvait que de l'actu Toyota **mondiale/USA**, qu'il écartait à juste titre (ce n'est pas « Toyota France »). En ajoutant la **presse auto française** (ex. journalauto.com) aux sources, il a sorti les bonnes news, en français, sur l'entité France :
- « Toyota France veut relancer la machine »
- « GCA reprend le panneau Toyota à Saumur »
- un changement de direction aux ventes sociétés de Toyota France.

**c) Les acteurs de niche / très peu médiatisés → souvent rien, et c'est légitime.**
Exemple **Motikon**, **Heijstee**, **Arte Lusso** : même la presse spécialisée n'a aucune actu récente sur eux. Le système ne sort rien, non par défaut technique, mais parce qu'**il n'existe pas de news publiques** sur ces sociétés. (À l'inverse, **Broad Arrow**, maison de ventes, a bien sorti l'annonce de sa vente inaugurale à Paris pendant Rétromobile.)

---

## 5. Comment vérifier la pertinence vous-même (checklist)

Prenez 5 exposants au hasard et, pour chaque article remonté, posez-vous 3 questions :

1. **Est-ce vraiment cette entreprise ?** (pas un homonyme, pas un concurrent, pas le secteur en général)
2. **Est-ce récent ?** (moins d'un an — la date est affichée)
3. **Est-ce utile à un commercial ?** (un signal : produit, rachat, ouverture, nomination, partenariat, prix…)

Si les 3 réponses sont « oui » → le système fait son travail.

Et surtout : **« 0 article » n'est pas forcément un bug.** Dans la majorité des cas, ça veut dire « pas de news publique récente et fiable sur cet exposant ». Pour le confirmer, tapez simplement le nom de l'exposant dans Google Actualités : si vous non plus ne trouvez rien de récent et de pertinent, le système a raison.

---

## 6. Les limites connues (pour éviter les surprises)

- **Sélectivité assumée** : peu d'articles par exposant, c'est le prix de la qualité.
- **Sociétés invisibles du web** : sans couverture presse, pas d'article possible.
- **Légère variabilité** : d'un lancement à l'autre, l'IA et le moteur de recherche peuvent renvoyer 1 ou 2 articles de différence sur un même exposant. C'est normal ; la tendance de fond est stable.
- **La presse spécialisée fait la différence** : plus le secteur du salon a de sources dédiées identifiées, meilleure est la couverture, surtout pour les acteurs locaux.

---

## 7. Pour aller plus loin (les analyses détaillées)

Pour auditer un exposant précis et voir **article par article pourquoi il est retenu ou écarté**, les rapports détaillés du test Rétromobile sont dans le dossier
[`knowledge/brief2-analyses/`](brief2-analyses/) (commencer par son [README](brief2-analyses/README.md)) :

- [`funnel-retromobile-baseline.md`](brief2-analyses/funnel-retromobile-baseline.md) — l'entonnoir complet + une section **« pourquoi le système est si restrictif »**. Le meilleur point d'entrée.
- [`funnel-retromobile-final.md`](brief2-analyses/funnel-retromobile-final.md) — le même test **avec la presse spécialisée** (ex. Toyota France qui passe de 0 à 3 actus).
- [`comparaison-modele-medium-vs-large.md`](brief2-analyses/comparaison-modele-medium-vs-large.md) — pourquoi on n'a pas juste « mis un modèle plus puissant ».

Ces fichiers sont **techniques mais lisibles** : chaque article y est marqué `✅ retenu` ou `❌ écarté` avec la raison. Pour un autre salon, on peut les régénérer sur demande.
