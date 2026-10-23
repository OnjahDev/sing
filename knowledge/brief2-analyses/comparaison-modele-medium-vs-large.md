# Brief 2 — A/B palier LLM (MEDIUM vs LARGE) sur la pertinence

Généré le 2026-06-30 · 100 % local · search+verify joué UNE fois par compte, puis classification du MÊME jeu vérifié par les deux paliers (écart imputable au seul modèle).

Lecture : `about` = isAboutExhibitor (T/F), `act` = isActionable, `conf` = confiance. ⚠️ = décision finale différente entre les deux paliers.

## Synthèse

| Compte | vérifiés | about=true (M → L) | retenus (M → L) |
|---|---|---|---|
| TOYOTA FRANCE | 22 | 0 → 18 | 0 → 15 |
| AUTO SPORTIVA | 26 | 1 → 1 | 1 → 0 |
| BROAD ARROW FRANCE SAS | 5 | 3 → 1 | 2 → 0 |
| AUDI AG - AUDI TRADITION | 21 | 18 → 12 | 12 → 8 |

---
## TOYOTA FRANCE

Vérifiés : **22** · retenus **MEDIUM 0 → LARGE 15** · about=true **MEDIUM 0 → LARGE 18**

| # | Article | MEDIUM | LARGE |
|---|---|---|---|
| 1 | Renault unveils military SUV prototype as automakers pursue defense op (2026-06-15) | about=false (about=F act=F conf=0.10) | about=false (about=F act=F conf=0.95) |
| 2 | Mercedes-Benz adds to AMG and Maybach lineup cachet even as pricing pu (2026-05-15) | about=false (about=F act=T conf=0.90) | ⭐ RETENU (about=T act=T conf=0.98) ⚠️ |
| 3 | Daisuke Toyoda: Toyota builds own AI to protect jobs, not replace work (2026-05-04) | about=false (about=F act=T conf=0.80) | ⭐ RETENU (about=T act=T conf=0.97) ⚠️ |
| 4 | Toyota tugs heartstrings, summons athletes in 2 Super Bowl spots (2026-02-06) | about=false (about=F act=F conf=0.70) | ⭐ RETENU (about=T act=T conf=0.99) ⚠️ |
| 5 | Toyota profit slides 43% after finance chief is tapped as new CEO (2026-02-06) | about=false (about=F act=T conf=0.90) | ⭐ RETENU (about=T act=T conf=0.98) ⚠️ |
| 6 | Big Energy. Bigger Versatility. A New Adventure Starts February 10th - (2026-02-02) | about=false (about=F act=F conf=0.20) | ⭐ RETENU (about=T act=T conf=0.95) ⚠️ |
| 7 | Toyota, Best EV/Hybrid Campaign: GAMA 2025 (2025-12-01) | about=false (about=F act=T conf=0.95) | ⭐ RETENU (about=T act=T conf=0.99) ⚠️ |
| 8 | Toyota, Best in Show: GAMA 2025 (2025-12-01) | about=false (about=F act=T conf=0.95) | ⭐ RETENU (about=T act=T conf=0.99) ⚠️ |
| 9 | Global Automotive Marketing Awards 2025 (2025-12-01) | about=false (about=F act=T conf=0.90) | ⭐ RETENU (about=T act=T conf=0.99) ⚠️ |
| 10 | Toyota’s charming holiday sales event campaign spurred demand (2025-12-01) | about=false (about=F act=T conf=0.95) | ⭐ RETENU (about=T act=T conf=0.99) ⚠️ |
| 11 | Renault to produce two new Geely-based cars in Brazil (2025-11-19) | about=false (about=F act=F conf=0.10) | about=false (about=F act=F conf=0.95) |
| 12 | Gallery: 2025 Toyota Hilux EV Photos (2025-11-12) | about=false (about=F act=T conf=0.90) | ⭐ RETENU (about=T act=T conf=0.98) ⚠️ |
| 13 | The Striking Toyota Corolla Concept Hits Reset on the Sedan (2025-10-29) | about=false (about=F act=T conf=0.85) | ⭐ RETENU (about=T act=T conf=0.97) ⚠️ |
| 14 | Toyota expands Land Cruiser range with new FJ model | Automotive World (2025-10-21) | about=false (about=F act=T conf=0.90) | ⭐ RETENU (about=T act=T conf=0.99) ⚠️ |
| 15 | 2026 Subaru Solterra: Another try for a competitive compact crossover (2025-09-08) | about=false (about=F act=F conf=0.10) | about=false (about=F act=F conf=0.95) |
| 16 | In nuclear disaster zone, Toyota-led drive plants the seeds of a clean (2025-09-08) | about=false (about=F act=T conf=0.80) | ⭐ RETENU (about=T act=T conf=0.98) ⚠️ |
| 17 | 2025 Automotive News All-Star: Stephen Brennan, Toyota Motor North Ame (2025-08-24) | about=false (about=F act=F conf=0.30) | ⭐ RETENU (about=T act=T conf=0.99) ⚠️ |
| 18 | Discover Our Range | Toyota Europe (2025-08-11) | about=false (about=F act=F conf=0.10) | non-actionnable (about=T act=F conf=0.95) ⚠️ |
| 19 | Cars &amp; Concepts: New and updated offerings from Toyota, Chevy, Aud (2025-07-31) | about=false (about=F act=F conf=0.10) | about=false (about=F act=F conf=0.90) |
| 20 | 2026 Toyota Tundra: A Bold New Chapter in Full-Size Pickup Excellence  (2025-07-22) | about=false (about=F act=T conf=0.90) | ⭐ RETENU (about=T act=T conf=0.99) ⚠️ |
| 21 | Our Long-Term 2025 Toyota Prius XLE Goes for the Low-Key Look (2025-07-03) | about=false (about=F act=F conf=0.10) | non-actionnable (about=T act=F conf=0.95) ⚠️ |
| 22 | Our Long-Term 2025 Toyota Prius XLE (2025-07-03) | about=false (about=F act=F conf=0.10) | non-actionnable (about=T act=F conf=0.95) ⚠️ |

## AUTO SPORTIVA

Vérifiés : **26** · retenus **MEDIUM 1 → LARGE 0** · about=true **MEDIUM 1 → LARGE 1**

| # | Article | MEDIUM | LARGE |
|---|---|---|---|
| 1 | A Forgotten Italian Automaker Is Back With A New Sports Car (2026-06-11) | about=false (about=F act=F conf=0.10) | about=false (about=F act=F conf=0.95) |
| 2 | Gucci car, anyone? Autocar&#x27;s &#x27;alternative&#x27; predictions  (2026-05-14) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=0.98) |
| 3 | Concorso Anantara Brings the Concours Back to Rome after 66 Years (2026-04-21) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 4 | One of These Cars Will Be Our 2026 Performance Car of the Year (2026-01-07) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 5 | Auto Sportiva | LinkedIn (2025-12-31) | ⭐ RETENU (about=T act=T conf=1.00) | non-actionnable (about=T act=F conf=0.95) ⚠️ |
| 6 | 2026 Maserati GranTurismo / GranCabrio Review, Pricing, and Specs (2025-12-04) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 7 | 2025 Global Automotive Marketing Awards - Automotive News (2025-12-01) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 8 | 2025 Global Automotive Marketing Awards - Automotive News (2025-12-01) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 9 | “Extreme” Bentley Supersports Returns As Most Driver-Focused Continent (2025-11-13) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 10 | Peugeot Polygon concept previews Hypersquare steering wheel for 2027 (2025-11-13) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 11 | This Forgotten Alfa Romeo Coupe Was More Than Just a Design Exercise (2025-11-07) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 12 | Alfa Romeo and Maserati Working Together, but Definitely not Merging (2025-11-05) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.95) |
| 13 | Still a Bona Fide Hustler: We Test the Refreshed 2026 Alfa Romeo Tonal (2025-10-29) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 14 | Lamborghini 2+2 future product plan (2025-09-21) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 15 | &quot;No Larger Than a Briefcase&quot;: Horse Powertrain Unveils 161-H (2025-09-14) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 16 | Concorso Italiano Is Back, and the Major Brands Are Well Represented (2025-08-19) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 17 | Jaguar’s transformation rolling out on schedule (2025-08-10) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 18 | GWM achieves dual growth in NEV &amp; global markets, Brazil plant rea (2025-08-08) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 19 | Panasonic: no slowdown in EV battery demand | Automotive World (2025-08-08) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 20 | Ford delays electric F-150 successor and van launches to 2028 | Automo (2025-08-08) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 21 | Musk terminates in-house AI chip development at Tesla | Automotive Wor (2025-08-08) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 22 | Great Wall launches first South American car plant | Automotive World (2025-08-08) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 23 | Tesla announces major Full Self-Driving upgrade coming | Automotive Wo (2025-08-08) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.98) |
| 24 | This Abandoned Alfa Romeo Dealer Hides a Treasure Trove of Iconic Cars (2025-08-07) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |
| 25 | Lamborghini Is Selling More Cars Than Ever. But It (2025-07-30) | about=false (about=F act=F conf=0.00) | about=false (about=F act=T conf=0.95) |
| 26 | 1974 Lancia Stratos: Rally-Car Legend For Sale on Bring a Trailer (2025-07-19) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=1.00) |

## BROAD ARROW FRANCE SAS

Vérifiés : **5** · retenus **MEDIUM 2 → LARGE 0** · about=true **MEDIUM 3 → LARGE 1**

| # | Article | MEDIUM | LARGE |
|---|---|---|---|
| 1 | Soci&#233;t&#233; BROAD ARROW FRANCE SAS (943456608) &#224; PARIS (750 (2026-06-30) | non-actionnable (about=T act=F conf=1.00) | non-actionnable (about=T act=F conf=0.95) |
| 2 | BROAD ARROW ANNOUNCES ITS INAUGURAL PARIS AUCTION TO BE HELD DURING R& (2026-06-16) | ⭐ RETENU (about=T act=T conf=0.95) | about=false (about=F act=T conf=0.90) ⚠️ |
| 3 | Broad Arrow | LinkedIn (2026-06-16) | ⭐ RETENU (about=T act=T conf=0.90) | about=false (about=F act=T conf=0.85) ⚠️ |
| 4 | Khloé Kardashian joins It’s a 10 Haircare as Global Brand Ambassador (2026-04-13) | about=false (about=F act=F conf=1.00) | about=false (about=F act=F conf=0.95) |
| 5 | Brand News: Pop-up for brands and support for reservists | The Jerusal (2025-10-22) | about=false (about=F act=F conf=1.00) | about=false (about=F act=F conf=0.95) |

## AUDI AG - AUDI TRADITION

Vérifiés : **21** · retenus **MEDIUM 12 → LARGE 8** · about=true **MEDIUM 18 → LARGE 12**

| # | Article | MEDIUM | LARGE |
|---|---|---|---|
| 1 | Audi Has 7 New Models Coming In 2026. Here (2026-05-08) | ⭐ RETENU (about=T act=T conf=0.95) | about=false (about=F act=T conf=0.80) ⚠️ |
| 2 | Audi, SAIC deepen partnership for co-owned new brand (2026-04-17) | ⭐ RETENU (about=T act=T conf=1.00) | about=false (about=F act=T conf=0.90) ⚠️ |
| 3 | Adidas, Audi Partner For Formula 1 Gear (2026-03-03) | ⭐ RETENU (about=T act=T conf=0.98) | ⭐ RETENU (about=T act=T conf=0.95) |
| 4 | Adidas, Audi Partner For Formula 1 Gear (2026-03-01) | doublon (about=T act=T conf=0.98) | doublon (about=T act=T conf=0.95) |
| 5 | Audi: New Formula 1 outfit aim to become must successful team in histo (2026-01-20) | ⭐ RETENU (about=T act=T conf=0.95) | ⭐ RETENU (about=T act=T conf=0.90) |
| 6 | All you need to know about Audi ahead of 2026 (2026-01-19) | doublon (about=T act=T conf=0.95) | ⭐ RETENU (about=T act=T conf=0.95) ⚠️ |
| 7 | Audi run 2026 car on track for the first time (2026-01-09) | ⭐ RETENU (about=T act=T conf=0.98) | ⭐ RETENU (about=T act=T conf=0.98) |
| 8 | Audi (2026-01-09) | about=false (about=F act=F conf=0.10) | about=false (about=F act=F conf=0.85) |
| 9 | Audi Hits Major F1 Journey Milestone In &quot;Relentless Pursuit Of Ex (2026-01-07) | ⭐ RETENU (about=T act=T conf=0.95) | ⭐ RETENU (about=T act=T conf=0.95) |
| 10 | Photos: Audi GT50 Concept | Motor1.com (2025-12-17) | non-actionnable (about=T act=F conf=0.80) | ⭐ RETENU (about=T act=T conf=0.90) ⚠️ |
| 11 | Audi Sets 2030 F1 Title Goal with Concept Car Launch (2025-11-13) | ⭐ RETENU (about=T act=T conf=0.98) | ⭐ RETENU (about=T act=T conf=0.95) |
| 12 | Gallery: Audi F1 Concept Car Photos (2025-11-13) | non-actionnable (about=T act=F conf=0.70) | non-actionnable (about=T act=F conf=0.85) |
| 13 | Audi Set to Reveal F1 Concept Car: Watch This Space! (2025-11-12) | ⭐ RETENU (about=T act=T conf=0.95) | ⭐ RETENU (about=T act=T conf=0.95) |
| 14 | Audi Succeeds When It Leads (2025-09-22) | non-actionnable (about=T act=F conf=0.30) | about=false (about=F act=F conf=0.80) ⚠️ |
| 15 | Audi (2025-09-19) | ⭐ RETENU (about=T act=T conf=0.90) | about=false (about=F act=T conf=0.90) ⚠️ |
| 16 | Audi Teams up With Adidas in Landmark Deal Ahead of F1 Debut (2025-09-10) | ⭐ RETENU (about=T act=T conf=0.98) | doublon (about=T act=T conf=0.95) ⚠️ |
| 17 | Audi Wants to Catch Mercedes by Selling Two Million Cars Annually (2025-09-03) | ⭐ RETENU (about=T act=T conf=0.90) | about=false (about=F act=T conf=0.85) ⚠️ |
| 18 | Gallery: Audi Concept C Photos (2025-09-03) | non-actionnable (about=T act=F conf=0.60) | non-actionnable (about=T act=F conf=0.80) |
| 19 | GWM achieves dual growth in NEV &amp; global markets, Brazil plant rea (2025-08-08) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=0.70) |
| 20 | Tesla announces major Full Self-Driving upgrade coming | Automotive Wo (2025-08-08) | about=false (about=F act=F conf=0.00) | about=false (about=F act=F conf=0.70) |
| 21 | Audi Admits It (2025-07-25) | ⭐ RETENU (about=T act=T conf=0.95) | about=false (about=F act=F conf=0.80) ⚠️ |

