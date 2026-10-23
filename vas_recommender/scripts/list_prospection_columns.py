"""Liste les colonnes de la vue `dwh.mvp_ai_vas_prospection` (datalake Azure SQL).

Lecture seule. Utilise la config existante (`vas_recommender.config.build_config`)
pour récupérer les credentials depuis l'environnement / `.env` du package, puis
interroge `INFORMATION_SCHEMA.COLUMNS`.

Usage :
    poetry run python scripts/list_prospection_columns.py
"""

from __future__ import annotations

from vas_recommender.config import build_config
from vas_recommender import datalake


QUERY = """
SELECT COLUMN_NAME, DATA_TYPE, ORDINAL_POSITION
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'dwh' AND TABLE_NAME = 'mvp_ai_vas_prospection'
ORDER BY ORDINAL_POSITION;
"""


def main() -> None:
    cfg = build_config()
    conn = datalake.connect(cfg)
    try:
        cursor = conn.cursor()
        cursor.execute(QUERY)
        rows = cursor.fetchall()
    finally:
        conn.close()

    print(f"Colonnes de [dwh].[mvp_ai_vas_prospection] : {len(rows)}")
    print("-" * 72)
    for column_name, data_type, ordinal in rows:
        print(f"{ordinal:>3}  {column_name!s:<45}  {data_type}")


if __name__ == "__main__":
    main()
