from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

import api as a
import qa_support as qa


@pytest.fixture
def client(tmp_path, monkeypatch):
    engine = a.create_engine("sqlite:///" + str(tmp_path / "test.db"))
    monkeypatch.setattr(a, "engine", engine)
    monkeypatch.setattr(a, "limits", {})
    a.migrate()
    monkeypatch.setattr(a, "fixture_reset", qa.reset)
    with a.Session(engine) as s:
        qa.provision(s)
        s.commit()
    yield TestClient(a.app)
    engine.dispose()


def post(c, path, **kw):
    r = c.post("/" + path, json=kw)
    assert r.status_code == 200, r.text
    return r.json()


def login(c, k="student"):
    return post(c, "auth/login", email=k + "@example.org", password=qa.password)


def register(c, **d):
    result = post(c, "auth/register", **{"confirm": d["password"], **d})
    assert result == {"role": "student"}
    assert state(c)["me"]["role"] == "student"


def state(c):
    return c.get("/state").json()


def test_register(client):
    d = {
        "email": "test@gmail.com",
        "id": 1,
        "password": "testing123",
        "name": "Test",
    }
    register(client, **d)
    post(client, "auth/logout")
    post(client, "auth/login", **d)
    assert state(client)["me"]["name"] == "Test"


def test_pool(client):
    c = client
    login(c)
    assert_catalogue(state(c))
    post(c, "student/join", id=1, item=1)
    post(c, "student/leave", id=1)
    post(c, "student/join", id=1, item=1)
    with ThreadPoolExecutor(2) as workers:
        assert sorted(
            workers.map(
                lambda _: c.post("/student/confirm", json={"id": 1}).status_code,
                range(2),
            )
        ) == [200, 409]
    o = state(c)["orders"][0]
    assert o["saved"] == 48 and o["amount"] == 120
    with a.Session(a.engine) as s:
        assert sum(x.saved for x in a.rows(s, a.Payment, order=o["order"])) == 240
        a.get(s, a.Order, o["order"]).start -= 31
        s.commit()
    post(c, "student/collect", id=o["id"], code=o["pin"])
    assert len(state(c)["rewards"]) == 2
    a.migrate()
    assert state(c)["orders"][0]["collected"]


def test_group(client):
    c = client
    login(c)
    f = TestClient(a.app)
    login(f, "friend")
    i = post(c, "student/create", kind="Group", point=1, id=1, item=2)["id"]
    post(f, "student/join", code=state(c)["pools"][-1]["code"], item=1)
    assert len(state(c)["pools"][-1]["members"]) == 2
    for x in [c, f]:
        post(x, "student/confirm", id=i)
    post(c, "student/finish", id=i)
    assert state(f)["orders"][0]["saved"] == 30
    login(c, "partner")
    assert c.post("/student/create", json={}).status_code == 403


def test_research(client):
    c = client
    login(c)
    post(c, "student/budget", value=3000, id=150)
    assert state(c)["spend"]["remaining"] == 3000 - (
        425 if a.datetime.now(a.IST).day > 1 else 0
    ) - sum(
        o["amount"]
        for o in state(c)["orders"]
        if a.datetime.fromtimestamp(o["created"], a.IST).month
        == a.datetime.now(a.IST).month
    )
    for q in ["lunch under 150", "मुझे 100 रुपये के अंदर खाना चाहिए", "veg food 100 mein"]:
        x = post(c, "recommend", name=q)
        assert x["cards"] and max(z["pooled"] for z in x["cards"]) <= x["cap"]
    post(c, "survey", answers=["2000"] + ["Yes"] * 9)
    assert "surveys" not in state(c)
    login(c, "admin")
    assert len([x for x in state(c)["surveys"] if not x["seed"]]) == 1
    assert (
        post(c, "simulate", values=[1, 100, 50, 2, 100, 10, 60, 6, 60, 4, 1, 1, 1])[
            "Pool margin"
        ]
        < 0
    )


def test_pass_and_partner(client):
    c = client
    login(c)
    post(c, "student/purchase", id=1, value=1)
    sub = state(c)["passes"][-1]
    b = {"id": sub["id"], "slot": a.now() + 120, "point": 1, "item": 1}
    post(c, "student/redeem", **b)
    assert c.post("/student/redeem", json=b).status_code == 400
    assert state(c)["passes"][-1]["credits"] == 0
    post(
        c,
        "student/book",
        id=1,
        slot=a.now() + 3600,
        item=5,
        name="Fest",
        point=1200,
        value=6,
    )
    login(c, "partner")
    assert c.post("/partner/menu", json={"id": 2}).status_code == 403
    o = state(c)["orders"][0]
    post(c, "partner/status", id=1, item=o["order"], name="Rejected")
    post(
        c,
        "partner/menu",
        id=1,
        item=1,
        name="Test dish",
        value=99,
        point=10,
        flags=[1, 1, 0],
    )
    assert state(c)["items"][0]["net"] == 89
    login(c)
    assert state(c)["passes"][-1]["credits"] == 1
    assert c.post("/admin/reset", json={"code": "RESET"}).status_code == 403
    login(c, "admin")
    post(c, "admin/reset", code="RESET")
    assert state(c)["items"][0]["net"] == 99


def test_expired(client):
    c = client
    login(c)
    i = post(c, "student/create", id=1, point=1, kind="Pool", item=1)["id"]
    post(c, "student/confirm", id=i)
    with a.Session(a.engine) as s:
        a.get(s, a.Pool, i).deadline = a.now() - 10
        s.commit()
    assert state(c)["orders"][0]["saved"] == 0
    assert c.post("/student/join", json={"id": i}).status_code == 409


def test_migrations_and_fee_conservation(tmp_path):
    import sqlite3
    from pathlib import Path

    with sqlite3.connect(tmp_path / "schema.db") as conn:
        for script in sorted(Path("migrations").glob("*_sqlite.sql")):
            conn.executescript(script.read_text())
        names = {
            x[0]
            for x in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
        assert names == set(a.Base.metadata.tables)
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    for n in range(1, 21):
        charges = [
            a.quote(a.Settings(delivery=61, tax=0, platform=0), 0, n, i)[0]
            for i in range(n)
        ]
        assert sum(charges) == 61 and max(charges) - min(charges) <= 1


def test_rejected_permissions_and_referral(client):
    c = client
    d = {
        "name": "Zoya",
        "password": "campustest",
        "email": "zoya@iitd.ac.in",
        "id": 2,
        "value": 1,
    }
    register(c, **d)
    assert c.post("/auth/verify", json={**d, "code": "123456"}).status_code == 400
    assert (
        c.post("/auth/register", json={**d, "confirm": d["password"]}).status_code
        == 409
    )
    assert c.post("/student/join", json={"id": 1}).status_code == 409
    assert c.post("/admin/settings", json={}).status_code == 403
    login(c)
    assert [x["points"] for x in state(c)["rewards"]] == [20]


def test_solo_cancellation_and_voucher(client):
    c = client
    login(c)
    with a.Session(a.engine) as s:
        a.award(s, 1, "Challenge fixture", 50)
        s.commit()
    post(c, "student/reward")
    assert c.post("/student/reward", json={}).status_code == 400
    before = state(c)["spend"]["remaining"]
    i = post(
        c, "student/create", id=1, kind="Solo", point=1, item=1, slot=a.now() + 300
    )["id"]
    post(c, "student/confirm", id=i)
    x = state(c)
    assert x["orders"][0]["amount"] == 158 and x["spend"]["remaining"] == before - 158
    post(c, "student/cancel", id=x["orders"][0]["id"])
    assert state(c)["spend"]["remaining"] == before and state(c)["coupons"] == 1


def test_preview_privacy_session_rotation_and_demo_off(client, monkeypatch):
    c = client
    guest = state(c)
    assert "host" not in guest["pools"][0]
    assert all(
        set(m) == {"name"} and m["name"].startswith("Student ")
        for m in guest["pools"][0]["members"]
    )
    assert c.post("/student/join", json={"id": 1}).status_code == 401
    login(c)
    old = TestClient(a.app)
    old.cookies.set("campus", c.cookies["campus"])
    post(c, "student/join", id=1)
    assert "lines" in state(c)["pools"][0]["members"][0]
    login(c, "partner")
    assert state(old)["me"] is None
    assert state(c)["leaders"] == []
    assert c.post("/admin/reset", json={"code": "RESET"}).status_code == 403
    with a.Session(a.engine) as s:
        s.get(a.User, 2).email = "partner@campus.demo"
        s.commit()
    assert state(c)["me"] is None
    monkeypatch.setattr(a, "demo", False)
    assert state(c)["me"] is None
    assert c.post("/auth/demo", json={"kind": "admin"}).status_code == 400


def test_dynamic_menu_budget_and_diet(client, monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    c = client
    login(c)

    def suggestions(q):
        return post(c, "recommend", name=q)

    assert suggestions("lunch under ₹9")["cards"] == []
    assert suggestions("₹900 for 10 days")["cap"] == 90
    assert suggestions("four friends under ₹500")["cap"] == 125
    before = suggestions("lunch under ₹150")["cards"]
    assert any(x["id"] == 1 and x["pooled"] == 120 for x in before)
    partner = TestClient(a.app)
    login(partner, "partner")
    post(
        partner,
        "partner/menu",
        id=1,
        item=1,
        name="Changed rice",
        value=77,
        point=5,
        flags=[1, 0, 1],
    )
    result = suggestions("lunch under ₹150")["cards"]
    assert any(
        x["name"] == "Changed rice" and x["price"] == 72 and x["pooled"] == 92
        for x in result
    )
    post(c, "student/diet", value=1)
    veg = {x["id"] for x in state(c)["items"] if x["veg"]}
    cards = suggestions("chicken under 150")["cards"]
    assert cards and all(x["id"] in veg for x in cards)
    post(c, "student/diet", value=0)
    post(
        partner,
        "partner/menu",
        id=1,
        item=2,
        name="Hidden rice",
        value=77,
        flags=[0, 1, 0],
    )
    assert all(x["id"] != 2 for x in suggestions("lunch under ₹150")["cards"])
    post(c, "student/budget", id=50, value=3000)
    assert suggestions("lunch under 150")["accountCap"] == 50
    assert suggestions("lunch under 150")["cap"] == 150
    assert suggestions("lunch")["cap"] == 50


def test_pool_repricing_and_checkout_guards(client):
    c = client
    login(c)
    f = TestClient(a.app)
    login(f, "friend")
    i = post(c, "student/create", kind="Pool", point=1, id=1, item=1)["id"]

    def view():
        return next(x for x in state(c)["pools"] if x["id"] == i)["members"]

    assert view()[0]["total"] == 168
    post(f, "student/join", id=i, item=2)
    assert f.post("/student/join", json={"id": i}).status_code == 409
    assert len(view()) == 2 and view()[0]["total"] == 138
    post(f, "student/leave", id=i)
    assert view()[0]["total"] == 168
    post(c, "student/change", id=i, item=1, value=-1)
    assert c.post("/student/confirm", json={"id": i}).status_code == 409
    post(c, "student/change", id=i, item=1, value=1)
    post(c, "student/confirm", id=i)
    post(c, "student/finish", id=i)
    o = state(c)["orders"][0]
    assert o["amount"] == 168 and o["saved"] == 0
    assert (
        f.post("/student/collect", json={"id": o["id"], "code": o["pin"]}).status_code
        == 400
    )


def test_persistent_reopen_and_simulation(client):
    login(client)
    post(client, "student/budget", id=321, value=4567)
    a.engine.dispose()
    a.migrate()
    assert state(client)["budget"]["monthly"] == 4567
    before = [1, 100, 100, 1, 100, 20, 0, 5, 60, 4, 1, 1, 1]
    x = post(client, "simulate", values=before)
    assert x["Pool margin"] == x["Individual margin"] == -3900
    before[6] = 100
    y = post(client, "simulate", values=before)
    assert (
        y["Pool trips"] == 20
        and y["Student savings"] == 4800
        and y["Pool margin"] == 900
    )
    before[7] = 0
    assert client.post("/simulate", json={"values": before}).status_code == 400
    assert (
        client.post("/survey", json={"answers": ["²"] + ["x"] * 9}).status_code == 400
    )


def test_partner_order_sequence_and_pickup_replay(client):
    c = client
    login(c)
    i = post(c, "student/create", kind="Solo", point=1, id=1, item=1)["id"]
    post(c, "student/confirm", id=i)
    o = state(c)["orders"][0]
    partner = TestClient(a.app)
    login(partner, "partner")
    assert state(partner)["orders"][0]["pin"] == ""
    for name in ["Preparing", "On the way", "Ready"]:
        post(partner, "partner/status", id=1, item=o["order"], name=name)
        assert state(c)["orders"][0]["status"] == name
    assert (
        c.post("/student/collect", json={"id": o["id"], "code": "bad"}).status_code
        == 400
    )
    other = TestClient(a.app)
    login(other, "friend")
    assert (
        other.post(
            "/student/collect", json={"id": o["id"], "code": o["pin"]}
        ).status_code
        == 400
    )
    post(c, "student/collect", id=o["id"], code=o["pin"])
    assert (
        c.post("/student/collect", json={"id": o["id"], "code": o["pin"]}).status_code
        == 400
    )
    assert sum(x["points"] for x in state(c)["rewards"]) == 10


def test_openapi_and_reset(client):
    assert len(client.get("/openapi.json").json()["paths"]) == 8
    assert client.get("/docs").status_code == 200
    login(client, "admin")
    assert client.post("/admin/reset", json={"code": "wrong"}).status_code == 403
    post(client, "admin/settings", flags=[61, 5, 7, 20, 5, 4, 3, 90])
    assert state(client)["settings"]["delivery"] == 61
    post(client, "admin/reset", code="RESET")
    restored = state(client)
    assert restored["me"] is None and restored["settings"]["delivery"] == 60
    assert len(restored["pools"]) == 8
    assert_catalogue(restored)


def assert_catalogue(d):
    assert {i["id"] for i in d["items"] if i["id"] <= 60} == set(range(1, 61))
    assert len(d["items"]) == len({i["name"].lower() for i in d["items"]}) >= 250
    assert len({i["category"] for i in d["items"]}) >= 20
    assert len(d["shops"]) >= 30 and len(d["colleges"]) >= 50


def test_security_recovery(client, monkeypatch):
    c = client
    creds = {"email": "  QA@Glbitm.ac.in ", "password": " SecretAbc  "}
    args = dict(**creds, name="New", id=1, confirm=creds["password"])
    assert (
        c.post("/auth/register", json={**args, "confirm": "wrong"}).status_code == 400
    )
    register(c, **args)
    assert state(c)["me"]["email"] == "qa@glbitm.ac.in"
    post(c, "auth/logout")
    for wrong in ["SecretAbc", " secretabc  "]:
        assert (
            c.post("/auth/login", json={**creds, "password": wrong}).status_code == 401
        )
    post(c, "auth/login", remember=True, **creds)
    assert next(iter(c.cookies.jar)).expires > a.now() + 86400
    with a.Session(a.engine) as s:
        u = a.one(s, a.User, email="qa@glbitm.ac.in")
        assert u.password != creds["password"] and a.matches(u, creds["password"])
    import sys

    import provision

    b = {
        "email": creds["email"],
        "new_password": "New-pass-2026",
        "confirm": "New-pass-2026",
    }
    for action in ("forgot", "reset", "verify"):
        assert c.post("/auth/" + action, json=b).status_code == 400
    assert state(c)["me"]
    monkeypatch.setattr(sys, "argv", ["provision.py", "reset-password", creds["email"]])
    monkeypatch.setattr(provision.getpass, "getpass", lambda prompt: b["new_password"])
    provision.main()
    assert state(c)["me"] is None
    assert c.post("/auth/reset", json=b).status_code == 400
    assert c.post("/auth/login", json=creds).status_code == 401
    post(c, "auth/login", email=b["email"], password=b["new_password"])
    post(
        c,
        "auth/change",
        password=b["new_password"],
        new_password=creds["password"],
        confirm=creds["password"],
    )
    post(c, "auth/login", **creds)
    assert (
        c.post(
            "/auth/login",
            json={"email": "student@campus.demo", "password": "CampusDemo8"},
        ).status_code
        >= 400
    )
    login(c)


def test_search_and_fallback(client, monkeypatch):
    import httpx

    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    c = client
    login(c)
    d = state(c)
    menu = {x["id"]: x for x in d["items"]}

    def ask(q, *history):
        return post(c, "recommend", name=q, answers=list(history))

    for q, key in [
        ("I want pizza", "Pizza"),
        ("piza", "Pizza"),
        ("Mujhe momos khane hain", "Momos"),
        ("momos under 100", "Momos"),
        ("Biryani under ₹150", "Biryani"),
        ("मुझे पनीर की सब्जी चाहिए।", "Curry"),
        ("Show me burgers", "Burger"),
    ]:
        x = ask(q)
        assert x["cards"] and not x["alternative"]
        assert all(
            menu[y["id"]]["category"] == key and y["pooled"] <= x["cap"]
            for y in x["cards"]
        )
    x = ask("Only vegetarian", "Show me pizza", "Under ₹150")
    assert (
        x["cap"] == 150
        and x["cards"]
        and all(
            menu[c["id"]]["veg"] and menu[c["id"]]["category"] == "Pizza"
            for c in x["cards"]
        )
    )
    assert ask("I have ₹500 for the next five days")["cap"] == 100
    assert ask("Suggest food for four people under ₹400")["cap"] == 100
    assert ask("sushi")["alternative"]
    assert (
        ask("Which Campus Pool can save me the most money?")["cards"][0]["saved"] == 50
    )
    assert ask("Show me something cheaper", "pizza")["cards"][0]["pooled"] == min(
        c["pooled"] for c in ask("cheapest pizza")["cards"]
    )
    expected = ask("pizza")
    monkeypatch.setenv("OPENAI_API_KEY", "fixture")

    def timeout(*args, **kwargs):
        raise httpx.ReadTimeout("fixture")

    monkeypatch.setattr(httpx, "post", timeout)
    assert ask("pizza") == expected
    for status in [429, 200]:

        def invalid(url, status=status, **kw):
            return httpx.Response(
                status,
                request=httpx.Request("POST", url),
                json={"choices": [{"message": {"content": '{"ids":[999999]}'}}]},
            )

        monkeypatch.setattr(httpx, "post", invalid)
        assert ask("pizza") == expected


def test_directory_isolation(client):
    from pathlib import Path

    c = client
    before = state(c)
    a.migrate()
    a.migrate()
    d = state(c)
    assert_catalogue(d)
    for k in ("items", "colleges", "shops"):
        assert before[k] == d[k]
        assert len(d[k]) == len({x["name"] for x in d[k]})
    assert all(
        Path(f"public/{x['image']}.webp").exists() and x["ingredients"] and x["prep"]
        for x in d["items"]
    )
    campus = c.get("/state?campus=2").json()
    assert campus["shops"] != d["shops"] and not campus["pools"]
    b = {"id": 2, "name": "QA", "email": "test@iitd.ac.in", "password": "TestOnly123"}
    register(c, **b)
    assert not c.get("/state?campus=1").json()["pools"]
    assert c.post("/student/join", json={"id": 1}).status_code == 409
    assert (
        c.post(
            "/student/create", json={"kind": "Pool", "id": 1, "point": 1}
        ).status_code
        == 400
    )
    missing = next(x for x in d["shops"] if x not in campus["shops"])
    assert (
        c.post(
            "/student/create",
            json={
                "kind": "Solo",
                "id": missing["id"],
                "point": campus["points"][0]["id"],
            },
        ).status_code
        == 400
    )
    post(c, "auth/request-college", name="Example", city="Delhi", state="Delhi")
    admin = TestClient(a.app)
    login(admin, "admin")
    assert state(admin)["requests"][0]["name"] == "Example"
    post(
        admin,
        "admin/college",
        id=2,
        code="iitd.ac.in",
        name="IIT Delhi",
        city="New Delhi",
        state="Delhi",
        value=0,
    )
    assert not any(x["id"] == 2 for x in state(TestClient(a.app))["colleges"])


def test_registration_security(client):
    c = client
    payload = {
        "email": "new.student+qa@gmail.com",
        "password": "Strong Pass!",
        "name": "Test Student",
        "id": 2,
        "confirm": "Strong Pass!",
    }
    for email in ["bad", "student@", "a..b@gmail.com"]:
        assert (
            c.post("/auth/register", json={**payload, "email": email}).status_code
            == 400
        )
    for k in ["student", "friend", "partner", "admin"]:
        assert c.post("/auth/demo", json={"kind": k}).status_code == 400
    assert (
        c.post("/auth/register", json={**payload, "role": "admin"}).status_code == 422
    )
    register(c, **payload)
    assert not state(c)["me"]["emailVerified"] and not state(c)["me"]["collegeVerified"]
    assert (
        c.post(
            "/auth/register", json={**payload, "email": payload["email"].upper()}
        ).status_code
        == 409
    )
    assert c.post("/auth/verify", json=payload).status_code == 400
    assert c.post("/admin/reset", json={"code": "RESET"}).status_code == 403
    assert c.post("/partner/menu", json={"id": 1}).status_code == 403


def test_budget_precedence_and_languages(client):
    c = client
    user = {
        "name": "Student",
        "email": "personal@outlook.com",
        "password": "Test 1234",
        "id": 1,
    }
    register(c, **user)
    d = state(c)
    menu = {i["id"]: i for i in d["items"]}
    shops = {i["id"]: i for i in d["shops"]}

    def ask(query, *history):
        return post(c, "recommend", name=query, answers=list(history))

    hindi = "मुझे 100 रुपये के अंदर खाना चाहिए"
    assert d["spend"]["remaining"] is None and ask("pizza")["cap"] is None
    for q in [
        hindi,
        "₹100",
        "Rs 100",
        "100 rupees",
        "100 रुपये",
        "100 रुपए",
        "100 के अंदर",
        "100 से कम",
        "under 100",
        "100 rupaye mein",
        "sau rupaye",
        "₹500 for 5 days",
        "₹400 for 4 people",
        "₹600 for 3 people for 2 days",
        "Food for 4 friends under ₹400",
        "I have ₹500 for the next 5 days",
    ]:
        r = ask(q)
        assert r["cap"] == 100 and r["cards"], q
        assert all(
            i["pooled"] <= 100 and i["pooled"] == i["solo"] - i["saved"]
            for i in r["cards"]
        )
    assert ask("2 pizzas")["cap"] is None
    assert ask("2 pizzas under 150")["cap"] == 150
    for q in [
        "मुझे पनीर खाना है।",
        "मुझे बिरयानी चाहिए।",
        "Pizza under ₹150",
        "Show me pizza.",
        "I want burgers.",
        "Mujhe momos khane hain.",
        "Chinese food under ₹120.",
        "High-protein food under ₹150.",
        "Vegetarian food under ₹100.",
    ]:
        r = ask(q)
        assert r["cards"] and not r["alternative"], q
        for i in r["cards"]:
            item = menu[i["id"]]
            assert item["available"] and item["net"] == i["price"]
            if "पनीर" in q:
                assert "Paneer" in i["name"]
            if "बिरयानी" in q:
                assert item["category"] == "Biryani"
            if "Chinese" in q:
                assert shops[item["restaurant"]]["cuisine"] == "Chinese"
            if "protein" in q:
                assert item["protein"]
            if "Vegetarian" in q:
                assert item["veg"]
    post(c, "student/budget", value=85, id=85)
    post(c, "student/purchase", id=1, value=1)
    assert state(c)["spend"]["remaining"] == 0
    r = ask(hindi)
    assert (
        r["requested"] == r["cap"] == 100 and r["warning"] and r["hindi"] and r["cards"]
    )
    assert max(x["pooled"] for x in r["cards"]) <= 100
    assert ask("Only vegetarian", "pizza under 150")["cap"] == 150
    assert ask("under ₹100", "pizza under ₹150")["cap"] == 100
    assert ask("sushi under ₹100")["reason"] == "unavailable"
    assert ask("pizza under ₹10")["reason"] == "budget"
    print("Hindi result", r["cap"], [(i["name"], i["pooled"]) for i in r["cards"]])


def test_pending_and_legacy(client, monkeypatch):
    creds = {"email": "pending@yahoo.com", "password": "Case 123"}
    salt = a.secrets.token_hex(16)
    legacy = salt + ":" + a.derive(creds["password"], salt, 16384)
    with a.Session(a.engine) as s:
        u = a.account(s, "Original", **creds, verified=0)
        u.password = legacy
        u.pin = "expired"
        s.commit()
    assert (
        client.post(
            "/auth/register",
            json={
                "email": creds["email"],
                "password": "replacement",
                "confirm": "replacement",
                "name": "Fake",
                "id": 1,
            },
        ).status_code
        == 409
    )
    assert (
        client.post(
            "/auth/login", json={**creds, "password": "replacement"}
        ).status_code
        == 401
    )
    with a.Session(a.engine) as s:
        assert a.one(s, a.User, email=creds["email"]).password == legacy
    post(client, "auth/login", **creds)
    assert state(client)["me"]["name"] == "Original"
    with a.Session(a.engine) as s:
        u = a.one(s, a.User, email=creds["email"])
        assert (
            u.verified
            and u.pin is None
            and u.password.startswith("s2:")
            and a.matches(u, creds["password"])
        )
    now = a.now()
    monkeypatch.setattr(a, "now", lambda: now + 86401)
    assert state(client)["me"] is None
    post(client, "auth/login", **creds)


def test_no_email_services(client, monkeypatch):
    for key in ("SMTP_HOST", "SMTP_PASSWORD", "SMTP_USER"):
        monkeypatch.delenv(key, raising=False)
    for email in [
        "local@gmail.com",
        "local@yahoo.com",
        "local@outlook.com",
        "local@glbitm.ac.in",
    ]:
        register(client, email=email, password="secure 123", name="Local", id=1)
        assert state(client)["me"]["email"] == email
        post(client, "auth/logout")
        assert not state(client)["me"]
    with a.Session(a.engine) as s:
        u = a.one(s, a.User, email="local@gmail.com")
        u.password = "unknown-encoding"
        s.commit()
    assert (
        client.post(
            "/auth/login", json={"email": "local@gmail.com", "password": "secure 123"}
        ).status_code
        == 401
    )
    for _ in range(51):
        r = client.post(
            "/auth/login",
            json={"email": "missing@example.org", "password": "incorrect"},
        )
    assert r.status_code == 429


def test_local_provisioning_and_disabled_reset(client, monkeypatch):
    import sys

    import provision

    monkeypatch.setattr(a, "fixture_reset", None)
    monkeypatch.setattr(
        provision.getpass, "getpass", lambda prompt: "Operator-pass-2026"
    )
    for role in ["admin", "partner"]:
        email = role + "-verified@example.org"
        monkeypatch.setattr(
            sys,
            "argv",
            ["provision.py", role, email, "--name", "Operator"]
            + (["--restaurant", "2"] if role == "partner" else []),
        )
        provision.main()
        assert post(
            client, "auth/login", email=email, password="Operator-pass-2026"
        ) == {"role": role}
        assert client.post("/admin/reset", json={"code": "RESET"}).status_code == 403
        assert (
            client.post("/student/budget", json={"value": 100, "id": 50}).status_code
            == 403
        )
        with pytest.raises(SystemExit):
            provision.main()


def test_last_place_and_invites(client):
    people = [client] + [TestClient(a.app) for _ in range(3)]
    for n, c in enumerate(people):
        register(
            c,
            id=2 if n == 3 else 1,
            email=f"place{n}@gmail.com",
            password="Strong-Test91",
            name="Campus Tester",
        )

    def create():
        return post(
            client, "student/create", kind="Pool", point=1, id=1, item=1, capacity=2
        )

    first = create()
    post(client, "student/leave", id=first["id"])
    pool = create()
    code = pool["code"]
    assert code != first["code"]

    def attempt(c, invite=code):
        return c.post("/student/join", json={"code": invite, "item": 1}).status_code

    assert attempt(people[1], "bad") == 400
    assert attempt(people[1], "0" * 16) == 409
    assert attempt(people[1], first["code"]) == 409
    assert attempt(people[3]) == 409
    assert attempt(client) == 409
    with ThreadPoolExecutor(2) as workers:
        assert sorted(workers.map(attempt, people[1:3])) == [200, 409]
    a.engine.dispose()
    a.migrate()
    current = next(p for p in state(client)["pools"] if p["id"] == pool["id"])
    assert (
        current["code"] == code and len(current["members"]) == current["capacity"] == 2
    )
    assert all(m["food"] == 99 for m in current["members"])


def test_production_boundary(client, monkeypatch):
    import secrets

    secret = secrets.token_hex(32)
    origin = "https://campus.example.org"
    monkeypatch.setattr(a, "production", True)
    monkeypatch.setattr(a, "origin", origin)
    monkeypatch.setattr(a, "proxy_secret", secret)
    assert client.get("/healthz").status_code == 200
    assert client.get("/state").status_code == 403
    client.headers.update({"x-campus-proxy": secret})
    assert client.post("/auth/logout", json={}).status_code == 403
    assert (
        client.post(
            "/auth/logout", headers={"origin": "https://other.example.org"}, json={}
        ).status_code
        == 403
    )
    client.headers.update({"origin": origin})
    assert client.post("/auth/logout", content="{}").status_code == 415
    login(client)
    assert not state(client)["resetEnabled"]
    session = next(iter(client.cookies.jar))
    assert session.secure and session.has_nonstandard_attr("HttpOnly")
    assert session.get_nonstandard_attr("SameSite") == "lax"
