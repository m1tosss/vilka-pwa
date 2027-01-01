"""Build the Pages snapshot solely from the public seed files in data/."""

import json
import os
import sys
from pathlib import Path


def main():
    os.environ["DATABASE_URL"] = "sqlite:///:memory:"
    from server import db

    db.init()
    public = {key: db.catalog[key] for key in ("recipes", "offers")}
    output = Path(sys.argv[1])
    output.write_text(
        json.dumps(public, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"{output}: {len(public['recipes'])} recipes, {len(public['offers'])} offers")


if __name__ == "__main__":
    main()
