"""Train the digits network that ships with the API, and save it beside the images.

    cd apps/api && python -m uv run python scripts/train_digits_reference.py

Run it after changing the digits model or its default settings; a test fails until you do.
"""

from glassbox_api.journeys.digits.reference import REFERENCE_PATH, save, train_reference


def main() -> None:
    ref = train_reference()
    save(ref)
    size = REFERENCE_PATH.stat().st_size
    print(f"Test accuracy {ref.evaluation.accuracy:.1%}, {size:,} bytes in {REFERENCE_PATH.name}")


if __name__ == "__main__":
    main()
