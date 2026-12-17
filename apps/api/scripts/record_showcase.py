"""Record the answers replay mode plays back, by asking the real assistant each suggested question.

Needs the API running locally with the assistant switched on (ANTHROPIC_API_KEY set):

    cd apps/api
    python -m uv run uvicorn glassbox_api.main:app --port 8000
    python -m uv run python scripts/record_showcase.py

Each question is asked once, for real (a few cents in total), and its full trace is saved to
src/glassbox_api/assistant/showcase.json. Commit that file to ship the recordings.
"""

import argparse
import json
import re

import httpx

from glassbox_api.assistant.service import SUGGESTIONS
from glassbox_api.assistant.showcase import SHOWCASE_PATH


def slugify(text: str, words: int = 6) -> str:
    return "-".join(re.findall(r"[a-z0-9]+", text.lower())[:words])


def ask(client: httpx.Client, question: str) -> str | None:
    """Ask one question and return its run id once the answer has finished."""
    with client.stream("POST", "/api/v1/chat", json={"question": question}) as response:
        response.raise_for_status()
        for line in response.iter_lines():
            if line.startswith("data: "):
                event = json.loads(line[6:])
                if event["type"] == "run.ended":
                    return str(event["run_id"])
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--api", default="http://localhost:8000", help="the running API")
    args = parser.parse_args()

    entries = []
    with httpx.Client(base_url=args.api, timeout=180) as client:
        status = client.get("/api/v1/assistant").json()
        if status["mode"] != "live":
            raise SystemExit(f"The assistant is {status['mode']!r} on {args.api}; it must be live.")
        for question in SUGGESTIONS:
            run_id = ask(client, question)
            trace = client.get(f"/api/v1/runs/{run_id}/trace").json() if run_id else None
            if not trace or trace["run"]["status"] != "ok":
                print(f"skipped (no finished answer): {question}")
                continue
            entries.append({"slug": slugify(question), "question": question, "trace": trace})
            cost = trace["run"]["result"]["cost_usd"]
            print(f"recorded ${cost:.4f}: {question}")
    SHOWCASE_PATH.write_text(
        json.dumps(entries, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"Wrote {len(entries)} answers to {SHOWCASE_PATH}")


if __name__ == "__main__":
    main()
