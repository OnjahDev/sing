# Couche data — vue d'ensemble (provenance + tables)

> Vision claire de la couche data : d'où viennent les données, par quel pipeline elles
> transitent, et dans quelle table PostgreSQL elles atterrissent. Base PostgreSQL unique
> (tables `expo_*`), multi-tenant par `expo_session` (un salon × année).

## 1. Provenance & flux de données (sources → pipelines → tables)

```mermaid
flowchart LR
  %% ===================== SOURCES EXTERNES =====================
  subgraph SRC["Sources externes"]
    direction TB
    DWH[("Azure SQL Data Lake<br/>schéma <b>dwh</b>")]
    SF[("Salesforce<br/>CRM")]
    KLIPSO[["Klipso / API Gaia<br/>(référentiel produits VAS)"]]
    SSO[["SSO / Better Auth<br/>(provider OAuth)"]]
    MISTRAL[["Mistral<br/>LLM + Files/OCR"]]
    WEB[["Tavily / Linkup<br/>(recherche web)"]]
    CSVMAN[/"CSV manuels versionnés<br/>data/input + docs/analyses"/]
  end

  subgraph DWHT["Vues du Data Lake"]
    direction TB
    V1["dwh.mvp_ai_vas_ventes"]
    V2["dwh.mvp_ai_vas_prospection"]
    V3["dwh.mvp_ai_vas_produit"]
    V4["dwh.fact_ca_commande_kli<br/>(dossiers Calypso)"]
    V5["dwh.dim_article<br/>(dimension articles · tarif_id_kli)"]
  end
  DWH --- V1 & V2 & V3 & V4 & V5
  KLIPSO -. "champs x_DLC / x_KPI / x_Marge" .-> V3
  KLIPSO -. "tarif_id_kli (pont catalogue)" .-> V5

  %% ===================== PIPELINES =====================
  subgraph PIPE["Pipelines d'ingestion"]
    direction TB
    RECO["<b>vas_recommender</b><br/>Python · FastAPI<br/>extract → recommendation → priorisation"]
    IMPORT["<b>back</b> · scripts data:import<br/>NestJS + Prisma (upsert ou delete+insert selon table)"]
    DLSQL["<b>back</b> · module datalake-sql<br/>mssql live (lectures directes dwh)"]
    LLMPIPE["<b>back</b> · pipeline LLM<br/>briefs / OCR / news Brief 2"]
    SFSYNC["<b>back</b> · sync tâches Salesforce"]
  end

  %% CSV produits par le moteur reco
  subgraph RECOOUT["Sorties CSV vas_recommender"]
    direction TB
    C_EXPO[/"exposants_cible.csv"/]
    C_RECO[/"recommendations.csv"/]
    C_PRIO[/"priorisation.csv"/]
    C_CAT[/"catalogue_vas_26.csv"/]
  end

  V1 & V2 & V3 & V4 --> RECO
  V1 & V5 -. "requête SQL docs/analyses<br/>(JOIN code_marketing → tarif_id_kli)" .-> CSVMAN
  CSVMAN -. "prediction_codemarketing.csv" .-> RECO
  RECO --> C_EXPO & C_RECO & C_PRIO & C_CAT
  C_EXPO & C_RECO & C_PRIO & C_CAT --> IMPORT
  DWH --> DLSQL
  SF --> DLSQL
  SF <--> SFSYNC
  MISTRAL --> LLMPIPE
  WEB --> LLMPIPE
  SSO --> AUTHT

  %% ===================== TABLES POSTGRES =====================
  subgraph PG["PostgreSQL — tables expo_* (un seul schéma applicatif)"]
    direction TB

    subgraph AUTHT["Auth (Better Auth)"]
      T_user["user"]
      T_sess["session"]
      T_acc["account"]
      T_ver["verification"]
    end

    subgraph CORE["Tenant & référentiels"]
      T_es["expo_session"]
      T_tax["expo_taxonomy_term"]
      T_sp["expo_salesperson"]
      T_grant["expo_email_role_grant"]
    end

    subgraph EXH["Exposants"]
      T_exh["expo_exhibitor"]
      T_prio["expo_exhibitor_prio"]
      T_brief["expo_exhibitor_brief_set"]
    end

    subgraph CAT["Catalogue produits"]
      T_prod["expo_product"]
      T_pg["expo_product_group"]
      T_pcat["expo_product_category"]
      T_img["expo_image"]
      T_pcs["expo_product_catalog_setting"]
    end

    subgraph RECODOM["Recommandation / scoring"]
      T_job["expo_reco_job"]
      T_gen["expo_product_score_generation"]
      T_score["expo_exhibitor_product_score"]
    end

    subgraph PLAN["Paniers & plans d'action"]
      T_cart["expo_recommendation_cart"]
      T_cartit["expo_recommendation_cart_item"]
      T_plan["expo_commercial_action_plan"]
      T_planp["expo_commercial_action_plan_product"]
    end

    subgraph SFDOM["Sync Salesforce"]
      T_tache["expo_tache_sf"]
      T_run["expo_sf_task_sync_run"]
      T_runit["expo_sf_task_sync_run_item"]
    end

    subgraph ANALYT["Analytics / référence"]
      T_roll["expo_vas_budget_tier_product_rollup"]
      T_fid["expo_vas_budget_tier_fidelity_stat"]
      T_mkt["marketing_code_predictions"]
    end

    subgraph CFG["Config & LLM"]
      T_set["expo_setting"]
      T_prompt["expo_prompt"]
      T_att["expo_llm_attachment"]
      T_objs["expo_session_commercial_objective"]
      T_objsp["expo_salesperson_commercial_objective"]
    end

    subgraph LEGACY["Démo / legacy (seed)"]
      T_cli["expo_client"]
      T_evt["expo_event"]
      T_ord["expo_order (+item)"]
      T_rec["expo_recommendation"]
    end
  end

  %% ---- arêtes de provenance détaillées ----
  IMPORT -- "exposants_cible.csv" --> T_exh
  IMPORT -- "priorisation.csv" --> T_prio
  IMPORT -- "recommendations.csv" --> T_score
  IMPORT -- "recommendations.csv (vague)" --> T_gen
  IMPORT -- "catalogue_vas_26.csv" --> T_prod
  IMPORT -- "cache JSON de session (fallback: recommendations)" --> T_pg
  IMPORT -- "import-vas-analysis (docs/analyses)" --> T_roll
  IMPORT -- "import-vas-analysis (docs/analyses)" --> T_fid
  IMPORT -- "prediction_codemarketing.csv" --> T_mkt

  DLSQL -. "lookup SF ids owner/account/opportunity (lecture, sans persistance)" .-> SFSYNC
  DLSQL -. "distinct taxonomie du lake (écrit par le provisioning de session)" .-> T_tax
  DLSQL -. "revenue / pénétration / panier moyen (lecture KPI, sans persistance)" .-> PG

  RECO -- "orchestré via job (callback)" --> T_job
  T_job --> T_gen

  LLMPIPE -- "brief1 + brief2" --> T_brief
  LLMPIPE -- "plan d'action (JSON)" --> T_plan
  LLMPIPE -- "Files/OCR Mistral" --> T_att
  LLMPIPE -- "domaines sources sectorielles (auto-discovery)" --> T_es

  SFSYNC -- "écrit Score__c / Potentiel_VAS__c / CA_VAS_Y__c / CA_VAS_Y_1__c" --> SF
  SFSYNC --> T_tache
  SFSYNC -- "journal d'audit" --> T_run
  T_run --> T_runit

  SSO -.-> T_user

  %% styles
  classDef src fill:#fde2e2,stroke:#c0392b,color:#000;
  classDef pipe fill:#e2ecfd,stroke:#2c64c0,color:#000;
  classDef csv fill:#fff3cd,stroke:#b8860b,color:#000;
  class DWH,SF,KLIPSO,SSO,MISTRAL,WEB,CSVMAN src;
  class RECO,IMPORT,DLSQL,LLMPIPE,SFSYNC pipe;
  class C_EXPO,C_RECO,C_PRIO,C_CAT csv;
```

## 2. Relations principales entre tables (clés étrangères)

```mermaid
erDiagram
  EXPO_SESSION   ||--o{ EXPO_EXHIBITOR : "session_id"
  EXPO_SESSION   ||--o{ EXPO_PRODUCT : "session_id"
  EXPO_SESSION   ||--o{ EXPO_PRODUCT_GROUP : "session_id"
  EXPO_SESSION   ||--o{ EXPO_TAXONOMY_TERM : "session_id"
  EXPO_SESSION   ||--o{ EXPO_EXHIBITOR_PRIO : "session_id"
  EXPO_SESSION   ||--o{ EXPO_RECO_JOB : "session_id"
  EXPO_SESSION   ||--o{ EXPO_PRODUCT_SCORE_GENERATION : "session_id"
  EXPO_SESSION   ||--o{ EXPO_SESSION : "previous_session_id (N-1)"
  EXPO_SESSION   ||--o{ EXPO_PROMPT : "session_id"
  EXPO_SESSION   ||--o{ EXPO_LLM_ATTACHMENT : "session_id"

  USER           ||--o{ SESSION : "userId"
  USER           ||--o{ ACCOUNT : "userId"
  USER           ||--o| EXPO_SALESPERSON : "userId"
  USER           ||--o| EXPO_EMAIL_ROLE_GRANT : "userId"

  EXPO_SALESPERSON ||--o{ EXPO_EXHIBITOR : "salespersonId (principal)"
  EXPO_SALESPERSON ||--o{ EXPO_RECOMMENDATION_CART : "salespersonId"
  EXPO_SALESPERSON ||--o{ EXPO_COMMERCIAL_ACTION_PLAN : "salespersonId"

  EXPO_EXHIBITOR ||--o{ EXPO_EXHIBITOR_PRIO : "exhibitorId"
  EXPO_EXHIBITOR ||--o{ EXPO_EXHIBITOR_BRIEF_SET : "exhibitorId"
  EXPO_EXHIBITOR ||--o| EXPO_TACHE_SF : "exhibitorId"
  EXPO_EXHIBITOR ||--o{ EXPO_RECOMMENDATION_CART : "exhibitorId"
  EXPO_EXHIBITOR ||--o{ EXPO_EXHIBITOR_PRODUCT_SCORE : "exhibitorId"

  EXPO_PRODUCT_GROUP ||--o{ EXPO_PRODUCT : "productGroupId"
  EXPO_PRODUCT_CATEGORY ||--o{ EXPO_PRODUCT : "categoryId"
  EXPO_IMAGE ||--o{ EXPO_PRODUCT : "imageId"
  EXPO_PRODUCT ||--o| EXPO_PRODUCT_CATALOG_SETTING : "productId"

  EXPO_PRODUCT_SCORE_GENERATION ||--o{ EXPO_EXHIBITOR_PRODUCT_SCORE : "productScoreGenerationId"
  EXPO_PRODUCT ||--o{ EXPO_EXHIBITOR_PRODUCT_SCORE : "productId"
  EXPO_RECO_JOB }o--o| EXPO_PRODUCT_SCORE_GENERATION : "productScoreGenerationId"

  EXPO_RECOMMENDATION_CART ||--o{ EXPO_RECOMMENDATION_CART_ITEM : "cartId"
  EXPO_PRODUCT ||--o{ EXPO_RECOMMENDATION_CART_ITEM : "productId"
  EXPO_COMMERCIAL_ACTION_PLAN ||--o{ EXPO_COMMERCIAL_ACTION_PLAN_PRODUCT : "planId"
  EXPO_EXHIBITOR_BRIEF_SET ||--o{ EXPO_COMMERCIAL_ACTION_PLAN : "briefSetId"

  EXPO_PRODUCT_SCORE_GENERATION ||--o{ EXPO_TACHE_SF : "first/last generation"
  EXPO_SF_TASK_SYNC_RUN ||--o{ EXPO_SF_TASK_SYNC_RUN_ITEM : "runId"
  EXPO_SESSION ||--o{ EXPO_SF_TASK_SYNC_RUN : "session_id"
```

## 3. Tableau de traçabilité (table → origine)

| Domaine | Table(s) | Origine / pipeline |
|---|---|---|
| Auth | `user`, `session`, `account`, `verification` | **SSO / Better Auth** (généré par `@better-auth/cli`) |
| Tenant | `expo_session` | Provisioning manuel (`data:create-session`) ; `news_search_domains` rempli auto par auto-discovery LLM |
| Exposants | `expo_exhibitor` | `exposants_cible.csv` (vas_recommender, depuis `dwh.mvp_ai_vas_prospection`) ; les SF ids owner/opportunity sont portés par le CSV, **pas** par un lookup live `datalake-sql` |
| Exposants | `expo_exhibitor_prio` | `priorisation.csv` (vas_recommender, étape priorisation) |
| Exposants | `expo_exhibitor_brief_set` | **Mistral** (briefs 1 & 2 générés) |
| Taxonomie | `expo_taxonomy_term` | **Provisioning de session** (`taxonomy-provisioning.service.ts`) via une requête distinct `datalake-sql` sur le lake |
| Catalogue | `expo_product`, `expo_product_group` | `catalogue_vas_26.csv` (vas_recommender, depuis `dwh.mvp_ai_vas_produit` + champs Klipso DLC/KPI/marge) |
| Catalogue | `expo_product_category`, `expo_image`, `expo_product_catalog_setting` | Catalogue + réglages admin |
| Scoring | `expo_exhibitor_product_score`, `expo_product_score_generation` | `recommendations.csv` (vas_recommender, étape recommendation) |
| Reco | `expo_reco_job` | Orchestration du moteur **FastAPI** (job + callback) |
| Paniers/plans | `expo_recommendation_cart(+item)`, `expo_commercial_action_plan(+product)` | Saisie commerciale (UI) ; contenu du plan généré par **Mistral** |
| Salesforce | `expo_tache_sf`, `expo_sf_task_sync_run(+item)` | **Salesforce** (lecture statut, écriture Score/Potentiel/CA) + journal d'audit local |
| Analytics | `expo_vas_budget_tier_product_rollup`, `expo_vas_budget_tier_fidelity_stat` | **CSV manuels** `docs/analyses` (`data:import-vas-analysis`). Requête SQL Azure joignant `dwh.mvp_ai_vas_ventes` × `dwh.dim_article` (`code_marketing`) ; `catalogProductId` = `dim_article.tarif_id_kli` |
| Analytics | `marketing_code_predictions` | **CSV manuel** `data/input/prediction_codemarketing.csv` (clé globale `productName`, **non** scopé session) |
| Config/LLM | `expo_setting`, `expo_prompt`, `expo_llm_attachment` | Admin UI / seed `back/prompts` ; pièces jointes via **Mistral Files/OCR** |
| Objectifs | `expo_session_commercial_objective`, `expo_salesperson_commercial_objective` | Saisie admin (UI) |
| Démo/legacy | `expo_client`, `expo_event`, `expo_order(+item)`, `expo_recommendation` | Seed (`data/seed.json`) — modèle générique non utilisé par le flux VAS |

### KPI lus en direct (sans persistance)
Le module `datalake-sql` interroge aussi le lake à la volée pour les tableaux de bord
(`session_revenue`, `session_vas_penetration`, `session_vas_average_basket`) : ces chiffres
ne sont pas stockés en base, ils sont calculés à la demande et exposés via GraphQL / PowerBI.
