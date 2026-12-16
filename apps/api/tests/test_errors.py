import httpx


async def test_404_is_problem_json(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/nope", headers={"X-Request-ID": "req-1"})
    assert r.status_code == 404
    assert r.headers["content-type"].startswith("application/problem+json")
    body = r.json()
    assert body["status"] == 404
    assert body["title"] == "Not Found"
    assert body["request_id"] == "req-1"
