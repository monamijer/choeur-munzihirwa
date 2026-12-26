def test_health(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_rejects_post(client):
    assert client.post("/api/v1/health").status_code == 405


def test_cors_allows_only_known_origins(client):
    known = client.get("/api/v1/health", HTTP_ORIGIN="https://monamijer.github.io")
    unknown = client.get("/api/v1/health", HTTP_ORIGIN="https://example.com")
    assert known["Access-Control-Allow-Origin"] == "https://monamijer.github.io"
    assert "Access-Control-Allow-Origin" not in unknown
