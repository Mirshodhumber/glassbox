"""Write the API's OpenAPI schema to a file, so the TypeScript client can be generated from it.

Usage: uv run python scripts/export_openapi.py ../../packages/api-client/openapi.json
"""

import json
import sys
from pathlib import Path

from glassbox_api.main import create_app


def main() -> None:
    target = Path(sys.argv[1] if len(sys.argv) > 1 else "openapi.json")
    schema = create_app().openapi()
    target.write_text(
        json.dumps(schema, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"Wrote {target}")


if __name__ == "__main__":
    main()
