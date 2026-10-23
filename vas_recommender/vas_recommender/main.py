"""Point d'entrée console (`[project.scripts] vas_recommender`)."""

from __future__ import annotations

from .cli import main

__all__ = ["main"]


if __name__ == "__main__":
    raise SystemExit(main())
