# Salesforce Task — absence du champ `WhatId` (sandbox PreprodCP)

Ce document décrit le constat sur l’org **PreprodCP**, les appels REST pour reproduire le problème, et une tâche **mode riche** créée pour l’exposant **VISIOPTIS**.

**Date des tests :** 2026-05-19  
**Org cible :** `https://cxpm--preprodcp.sandbox.my.salesforce.com`  
**Authentification :** OAuth 2.0 JWT Bearer (utilisateur d’intégration `vasintegration@comexposium.com`)  
**Version API :** `v67.0` (auto-détectée si `SF_API_VERSION` non défini)

---

## 1. Contexte métier VAS

L’application **VAS** crée des tâches Salesforce (record type **VAS**) pour transmettre aux commerciaux les produits recommandés pour un exposant.

- Lien vers le catalogue VAS : champ custom `**Catalogue_VAS__c`** (type URL sur l’objet `Task`).
- L’id compte Salesforce (`001…`) est résolu côté DataLake mais **ne peut pas** être posé sur `WhatId` dans cet org (voir ci-dessous).
- Contournement actuel : `Catalogue_VAS__c`, `Subject`, `Description`, `OwnerId` (commercial).

---

## 2. Synthèse du problème `WhatId`


| Vérification                                           | Résultat                                                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `GET …/sobjects/Task/describe`                         | `**WhatId` absent** de la liste des champs (41 champs exposés). `**WhoId` absent** également.      |
| `POST …/sobjects/Task/` avec `WhatId` dans le JSON     | **HTTP 400** — `INVALID_FIELD` : *No such column 'WhatId' on sobject of type Task*                 |
| Lecture d’une tâche créée (`GET …/sobjects/Task/{id}`) | Réponse **sans** propriété `WhatId` (champ inexistant sur l’objet pour cet utilisateur / cet org). |


**Conclusion :** ce n’est pas un oubli dans le code VAS seul ; l’API REST indique que la colonne `WhatId` n’existe pas sur `Task` pour cette org / ce profil d’accès.

**Champ de remplacement utilisé par VAS :** `Catalogue_VAS__c` (URL, `createable` / `updateable`).

---

## 3. Variables d'environnement 

```env
SF_LOGIN_URL=https://test.salesforce.com
SF_CLIENT_ID=<Consumer Key Connected App JWT>
SF_USERNAME=vasintegration@comexposium.com
SF_PRIVATE_KEY_PATH=<chemin vers clé privée .key>
# Optionnel :
# SF_API_VERSION=v67.0
# SF_TASK_RECORD_TYPE=VAS
# SF_TASK_RECORD_TYPE_ID=012bd000001eaAfAAI
```

---

## 4. Étape A — Obtenir un jeton d’accès (JWT Bearer)

**Requête :**

```http
POST https://test.salesforce.com/services/oauth2/token
Content-Type: application/x-www-form-urlencoded

grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer
&assertion=<JWT_RS256>
```

Le JWT est signé avec la clé privée de la Connected App (`iss` = `SF_CLIENT_ID`, `sub` = `SF_USERNAME`, `aud` = `SF_LOGIN_URL`, `exp` ≈ maintenant + 3 min).

**Réponse attendue (extrait) :**

```json
{
  "access_token": "00D…",
  "instance_url": "https://cxpm--preprodcp.sandbox.my.salesforce.com",
  "token_type": "Bearer"
}
```

---

## 5. Étape B — `describe` Task : `WhatId` invisible

**Requête :**

```http
GET https://cxpm--preprodcp.sandbox.my.salesforce.com/services/data/v67.0/sobjects/Task/describe
Authorization: Bearer <access_token>
```

**Résultat observé (2026-05-19) :**

- HTTP **200**
- **41** champs listés
- Aucun champ nommé `WhatId` ni `WhoId`
- Présence de `WhatCount` / `WhoCount` (lecture seule)
- Champ custom `**Catalogue_VAS__c`** présent (`type`: `url`, `createable`: true)

**Liste complète des noms de champs retournés :**

```
Id, RecordTypeId, WhoCount, WhatCount, Subject, ActivityDate, Status, Priority,
IsHighPriority, OwnerId, Description, CurrencyIsoCode, IsDeleted, IsClosed,
CreatedDate, CreatedById, LastModifiedDate, LastModifiedById, SystemModstamp,
IsArchived, CallDurationInSeconds, CallType, CallDisposition, CallObject,
ReminderDateTime, IsReminderSet, RecurrenceActivityId, IsRecurrence,
RecurrenceStartDateOnly, RecurrenceEndDateOnly, RecurrenceTimeZoneSidKey,
RecurrenceType, RecurrenceInterval, RecurrenceDayOfWeekMask, RecurrenceDayOfMonth,
RecurrenceInstance, RecurrenceMonthOfYear, RecurrenceRegeneratedType, TaskSubtype,
CompletedDateTime, Catalogue_VAS__c
```

---

## 6. Étape C — Création impossible avec `WhatId` renseigné

**Requête :**

```http
POST https://cxpm--preprodcp.sandbox.my.salesforce.com/services/data/v67.0/sobjects/Task/
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Corps JSON (exemple) :**

```json
{
  "OwnerId": "005bd00000KrNiwAAF",
  "RecordTypeId": "012bd000001eaAfAAI",
  "Subject": "[VAS] WhatId probe - consultant doc",
  "Description": "Test reproduction WhatId",
  "Status": "Not Started",
  "Priority": "Normal",
  "ActivityDate": "2026-05-19",
  "WhatId": "0012000001HyKSHAA3"
}
```

(`0012000001HyKSHAA3` = id compte VISIOPTIS issu du DataLake pour la session courante.)

**Réponse observée :**

- HTTP **400**
- Corps :

```json
[
  {
    "message": "No such column 'WhatId' on sobject of type Task",
    "errorCode": "INVALID_FIELD"
  }
]
```

---

## 7. Tâche mode riche — exposant VISIOPTIS

### 7.1 Création (flux production VAS)

Commande exécutée :

```bash
npm run task:create-rich -- "VISIOPTIS" "fabrice.esso@comexposium.com"
```


| Élément                                          | Valeur                                                     |
| ------------------------------------------------ | ---------------------------------------------------------- |
| **Exposant**                                     | VISIOPTIS (`exhibitorId` catalogue VAS : `C00106629`)      |
| **Commercial (OwnerId)**                         | `00520000003ojEbAAI`                                       |
| **Compte SF résolu (DataLake, non envoyé à SF)** | `0012000001HyKSHAA3`                                       |
| **Record type**                                  | VAS — `012bd000001eaAfAAI`                                 |
| **Catalogue VAS**                                | `https://vas-staging.comexposium.com/exhibitors/C00106629` |
| **Id Task Salesforce créée**                     | `**00Tbd00000JVAUnEAP`**                                   |


**Réponse HTTP de création (comportement API standard après `POST` réussi) :**

```json
{
  "id": "00Tbd00000JVAUnEAP",
  "success": true,
  "errors": []
}
```

**Sujet attendu dans Salesforce :** `VAS — Produits recommandés — VISIOPTIS`

**Corps `POST` effectivement envoyé par VAS** (équivalent ; sans `WhatId`) :

```json
{
  "OwnerId": "00520000003ojEbAAI",
  "RecordTypeId": "012bd000001eaAfAAI",
  "Subject": "VAS — Produits recommandés — VISIOPTIS",
  "Description": "<texte brut — liste des produits recommandés>",
  "Status": "Not Started",
  "Priority": "Normal",
  "ActivityDate": "2026-05-19",
  "Catalogue_VAS__c": "https://vas-staging.comexposium.com/exhibitors/C00106629"
}
```

### 7.2 Lecture REST de `00Tbd00000JVAUnEAP` (utilisateur d’intégration)

**Requête :**

```http
GET https://cxpm--preprodcp.sandbox.my.salesforce.com/services/data/v67.0/sobjects/Task/00Tbd00000JVAUnEAP
Authorization: Bearer <access_token vasintegration>
```

**Réponse observée (2026-05-19) :**

- HTTP **404**
- Corps :

```json
[
  {
    "errorCode": "NOT_FOUND",
    "message": "The requested resource does not exist"
  }
]
```

**SOQL (même utilisateur) :**

```sql
SELECT Id, Subject, Status, OwnerId, Catalogue_VAS__c
FROM Task
WHERE Id = '00Tbd00000JVAUnEAP'
```

→ `totalSize: 0` (aucun enregistrement visible).

**Interprétation pour le consultant :** la création renvoie bien un `id`, mais l’utilisateur `**vasintegration`** ne semble **pas avoir la visibilité en lecture** sur les tâches dont il n’est pas propriétaire (`OwnerId` = commercial). À vérifier côté Salesforce : règles de partage des activités, « View All » sur Task, ou lecture avec un utilisateur ayant accès au dossier du commercial **[fabrice.esso@comexposium.com](mailto:fabrice.esso@comexposium.com)**.

**Lien Lightning (à adapter si le domaine Lightning diffère) :**

```text
https://cxpm--preprodcp.sandbox.lightning.force.com/lightning/r/Task/00Tbd00000JVAUnEAP/view
```

### 7.3 Exemple de lecture REST réussie (même org, owner = intégration)

Pour documenter à quoi ressemble un `GET` Task **lorsque** l’appelant peut lire l’enregistrement, une tâche de référence a été créée avec `**OwnerId` = utilisateur d’intégration** (même sujet / catalogue VISIOPTIS) :


| Champ       | Valeur                                  |
| ----------- | --------------------------------------- |
| **Id**      | `00Tbd00000JVAZdEAP`                    |
| **OwnerId** | `005bd00000KrNiwAAF` (`vasintegration`) |


`**GET …/sobjects/Task/00Tbd00000JVAZdEAP` — HTTP 200 (extrait JSON réel) :**

```json
{
  "attributes": {
    "type": "Task",
    "url": "/services/data/v67.0/sobjects/Task/00Tbd00000JVAZdEAP"
  },
  "Id": "00Tbd00000JVAZdEAP",
  "RecordTypeId": "012bd000001eaAfAAI",
  "WhoCount": 0,
  "WhatCount": 0,
  "Subject": "VAS — Produits recommandés — VISIOPTIS (lecture API intégration)",
  "ActivityDate": "2026-05-19",
  "Status": "Not Started",
  "Priority": "Normal",
  "OwnerId": "005bd00000KrNiwAAF",
  "Description": "Tâche de référence pour documentation consultant SF. Exposant VISIOPTIS, catalogue VAS.",
  "Catalogue_VAS__c": "https://vas-staging.comexposium.com/exhibitors/C00106629",
  "CreatedDate": "2026-05-19T15:36:15.000+0000",
  "CreatedById": "005bd00000KrNiwAAF",
  "LastModifiedDate": "2026-05-19T15:36:15.000+0000",
  "TaskSubtype": "Task"
}
```

**Remarque :** la réponse ne contient toujours **pas** `WhatId` — cohérent avec le `describe`.

La tâche **métier** à retrouver pour VISIOPTIS reste `**00Tbd00000JVAUnEAP`** (owner commercial). La tâche `00Tbd00000JVAZdEAP` sert uniquement d’illustration technique de lecture API.

---

## 8. Ce que l’équipe VAS attend du consultant Salesforce

1. **Pourquoi `WhatId` / `WhoId` n’apparaissent pas** dans `Task/describe` sur PreprodCP (paramétrage activités, record type Action/VAS, FLS, modèle d’activités, etc.).
2. **Existe-t-il un autre champ ou mécanisme** pour lier la tâche au compte (`0012000001HyKSHAA3` pour VISIOPTIS) ?
3. **Partage des tâches** : l’utilisateur d’intégration doit-il pouvoir relire en API les tâches créées pour le compte d’un autre `OwnerId` ?
4. Validation que `**Catalogue_VAS__c`** est le bon véhicule de lien vers VAS en l’absence de `WhatId`.

---

## 9. Identifiants créés pendant la session de test 


| Id Task              | Contexte                                            |
| -------------------- | --------------------------------------------------- |
| `00Tbd00000JVA0AEAX` | Première création rich VISIOPTIS (doublon)          |
| `00Tbd00000JVAUnEAP` | **Tâche rich VISIOPTIS retenue** (owner commercial) |
| `00Tbd00000JVAY1EAP` | Probe POST direct (owner commercial)                |
| `00Tbd00000JVAZdEAP` | Tâche doc lecture API (owner intégration)           |


