"""Download the California housing dataset and write the CSV that Glassbox ships with.

Source: StatLib (Pace & Barry, "Sparse Spatial Autoregressions", 1997), from the 1990 US
Census. One row per census block group. The archive is checked against a known SHA-256 before use.

    uv run python scripts/fetch_california_housing.py
"""

import hashlib
import io
import sys
import tarfile
import urllib.request
from pathlib import Path

URL = "https://ndownloader.figshare.com/files/5976036"
SHA256 = "aaa5c9a6afe2225cc2aed2723682ae403280c4a3695a2ddda4ffb5d8215ea681"
MEMBER = "CaliforniaHousing/cal_housing.data"
HEADER = (
    "longitude,latitude,house_age,total_rooms,total_bedrooms,"
    "population,households,median_income,median_house_value"
)
OUT = Path(__file__).resolve().parents[1] / (
    "src/glassbox_api/journeys/house_prices/data/california_housing.csv"
)


def _trim(value: str) -> str:
    number = float(value)
    return str(int(number)) if number.is_integer() else f"{number:.4f}".rstrip("0")


def main() -> int:
    with urllib.request.urlopen(URL, timeout=60) as response:
        archive = response.read()
    digest = hashlib.sha256(archive).hexdigest()
    if digest != SHA256:
        print(f"Checksum mismatch: got {digest}", file=sys.stderr)
        return 1
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
        member = tar.extractfile(MEMBER)
        if member is None:
            print(f"{MEMBER} not found in archive", file=sys.stderr)
            return 1
        lines = member.read().decode("ascii").splitlines()
    rows = [",".join(_trim(v) for v in line.split(",")) for line in lines if line.strip()]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join([HEADER, *rows]) + "\n", encoding="utf-8", newline="\n")
    print(f"Wrote {len(rows)} rows to {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
