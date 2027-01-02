"""What the tests of a connected assistant share: a key with every section on, calls of tools,
friends, and an entry of a watchlist that came from TMDB. Everything is made up."""

from typing import Any

from fastapi.testclient import TestClient

from app.models import Section
from tests.conftest import SignedInUser

API = "/api/v1"
TOOLS = f"{API}/assistant/tools"
EVERY_SECTION = [one.value for one in Section]
NOBODY = "00000000-0000-4000-8000-000000000000"
Headers = dict[str, str]


def switch(client: TestClient, user: SignedInUser, *sections: str) -> None:
    """These sections are on, the others are off: the member has chosen so in the profile."""
    send(client, user, "PATCH", "/auth/me", {"enabled_sections": sections})


def connect(client: TestClient, user: SignedInUser) -> dict[str, Any]:
    switch(client, user, *EVERY_SECTION)
    created: dict[str, Any] = send(client, user, "POST", "/assistant/connections", {"name": "Demo"})
    return created


def key_of(client: TestClient, user: SignedInUser) -> Headers:
    return {"Authorization": f"Bearer {connect(client, user)['key']}"}


def ask(client: TestClient, key: Headers, tool: str, /, **arguments: Any) -> Any:
    return client.post(f"{TOOLS}/{tool}", json=arguments, headers=key)


def use(client: TestClient, key: Headers, tool: str, /, **arguments: Any) -> Any:
    response = ask(client, key, tool, **arguments)
    assert response.status_code < 400, (tool, response.text)
    return response.json()


def offered(client: TestClient, key: Headers) -> dict[str, Any]:
    listed = client.get(TOOLS, headers=key)
    assert listed.status_code == 200, listed.text
    return {one["name"]: one for one in listed.json()["items"]}


def send(client: TestClient, user: SignedInUser, method: str, path: str, body: Any = None) -> Any:
    response = client.request(method, f"{API}{path}", json=body, headers=user.headers)
    assert response.status_code < 400, (path, response.text)
    return response.json() if response.content else None


def after_a_yes(client: TestClient, key: Headers, tool: str, /, **arguments: Any) -> Any:
    """Both calls of a tool that asks first; the answer of the second."""
    asked = use(client, key, tool, **arguments)
    return use(client, key, tool, **arguments, confirm=asked["confirm"])


def delete(client: TestClient, key: Headers, what: str, found_id: str) -> dict[str, Any]:
    """Both calls; the answer of the first."""
    asked: dict[str, Any] = use(client, key, "delete", what=what, id=found_id)
    assert asked["deleted"] is False, asked
    again = {"what": what, "id": found_id, "confirm": asked["confirm"]}
    assert use(client, key, "delete", **again) == {"deleted": True}
    assert ask(client, key, "delete", what=what, id=found_id).status_code == 404
    return asked


def film(client: TestClient, user: SignedInUser) -> tuple[str, str]:
    """A watchlist with an entry from TMDB, which has a made-up name and poster."""
    watchlist = send(client, user, "POST", "/watchlists", {"name": "Evenings"})["id"]
    entry = {
        "watchlist_id": watchlist,
        "title": "Secretname of the Sea",
        "original_title": "Secretname Original",
        "kind": "movie",
        "year": 1987,
        "tmdb_type": "movie",
        "tmdb_id": 4242,
        "poster_path": "/secretname.jpg",
    }
    return watchlist, send(client, user, "POST", "/titles", entry)["id"]


def befriend(client: TestClient, one: SignedInUser, other: SignedInUser) -> None:
    for asker, asked in ((one, other), (other, one)):
        path = f"{API}/friends/{asked.user.id}"
        assert client.put(path, headers=asker.headers).status_code < 300
