import hashlib
import hmac
import json
import math
import os
import re
import secrets
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from email_validator import EmailNotValidError, validate_email
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import (
    JSON,
    Column,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    create_engine,
    event,
    text,
)
from sqlalchemy.orm import Session, declarative_base

import catalogue
import intent

production = os.getenv("APP_ENV") == "production" or os.getenv("RENDER") == "true"
origin = os.getenv("APP_ORIGIN", "")
proxy_secret = os.getenv("PROXY_SECRET", "")
if production and (
    not re.fullmatch(r"https://[a-z0-9.-]+(:[0-9]+)?", origin)
    or not re.fullmatch("[a-f0-9]{64}", proxy_secret)
):
    raise RuntimeError("Set APP_ORIGIN and a private 32-byte hexadecimal PROXY_SECRET")
app = FastAPI(
    title="Campus demo",
    version="1",
    openapi_url=None if production else "/openapi.json",
)


@app.middleware("http")
async def protect(request: Request, call_next):
    if production and request.url.path != "/healthz":
        headers = request.headers
        if not hmac.compare_digest(
            headers.get("x-campus-proxy", "").encode(), proxy_secret.encode()
        ):
            return JSONResponse({"detail": "Proxy required"}, status_code=403)
        if headers.get("origin", origin) != origin or (
            request.method != "GET" and headers.get("origin") != origin
        ):
            return JSONResponse({"detail": "Origin rejected"}, status_code=403)
        if (
            request.method == "POST"
            and headers.get("content-type", "").split(";")[0].strip()
            != "application/json"
        ):
            return JSONResponse({"detail": "JSON required"}, status_code=415)
    response = await call_next(request)
    if production:
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response


@app.get("/healthz", include_in_schema=False)
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1 FROM settings LIMIT 1")).one()
    return {"ok": True}


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # FastAPI normally includes the submitted input, possibly a secret.
    field = exc.errors()[0]["loc"][-1]
    text = {
        "email": "Enter a valid email address",
        "password": "Check password length (maximum 128)",
        "name": "Use a name up to 100 characters",
        "code": "Invalid code",
    }.get(field, "Check the submitted fields")
    return JSONResponse(status_code=422, content={"detail": text})


Base = declarative_base()
ROOT = Path(__file__).resolve().parent
database_url = os.getenv("DATABASE_URL", "sqlite:///campus.db")
database_url = re.sub(r"^postgres(?:ql)?://", "postgresql+psycopg://", database_url)
if production and not database_url.startswith("postgresql+psycopg://"):
    raise RuntimeError("Production requires a persistent PostgreSQL DATABASE_URL")
if (
    database_url.startswith("sqlite:///")
    and not database_url.startswith("sqlite:////")
    and database_url != "sqlite:///:memory:"
):
    database_url = "sqlite:///" + str(ROOT / database_url[10:])
engine = create_engine(
    database_url,
    pool_pre_ping=True,
    hide_parameters=True,
    connect_args={"sslmode": "require"} if production else {},
)
sqlite = engine.dialect.name == "sqlite"
if sqlite:

    @event.listens_for(engine, "connect")
    def setup(c, _):
        c.execute("PRAGMA foreign_keys=ON")
        c.execute("PRAGMA busy_timeout=10000")


def now():
    return int(time.time())


def model(table, unique=(), **fields):
    """Create a mapped SQLAlchemy class. String field specifications reference a parent table."""
    attrs = {
        "__tablename__": table,
        "id": Column(Integer, primary_key=True),
        "created": Column(Integer, default=now, index=True),
    }
    if unique:
        attrs["__table_args__"] = (UniqueConstraint(*unique),)
    for k, v in fields.items():
        attrs[k] = (
            Column(Integer, ForeignKey(v + ".id"), index=True)
            if isinstance(v, str)
            else Column(v)
        )
    return type(table, (Base,), attrs)


College = model("colleges", name=String, domain=String)
User = model(
    "users",
    ("email",),
    name=String,
    email=String,
    password=String,
    role=String,
    campus="colleges",
    verified=Integer,  # Legacy column denotes account activation only, never email ownership.
    pin=String,
    token=String,
    expires=Integer,
    ref=Integer,
    veg=Integer,
)
Point = model("pickup_points", campus="colleges", name=String, note=String)
Budget = model("budgets", ("student",), student="users", monthly=Integer, daily=Integer)
Shop = model(
    "restaurants",
    name=String,
    owner="users",
    rating=Integer,
    cuisine=String,
    eta=Integer,
    capacity=Integer,
    available=Integer,
)
Item = model(
    "menu_items",
    restaurant="restaurants",
    name=String,
    price=Integer,
    veg=Integer,
    available=Integer,
    offer=Integer,
    until=Integer,
    protein=Integer,
)
Pool = model(
    "pools",
    ("code",),
    restaurant="restaurants",
    point="pickup_points",
    host="users",
    kind=String,
    deadline=Integer,
    scheduled=Integer,
    code=String,
    status=String,
    seed=Integer,
)
PoolLimit = model("pool_limits", ("pool",), pool="pools", places=Integer)
Hours = model("service_hours", ("restaurant",), restaurant="restaurants", late=Integer)
Member = model(
    "participants", ("pool", "student"), pool="pools", student="users", ready=Integer
)
Cart = model("carts", ("member",), member="participants")
Line = model(
    "cart_items",
    ("cart", "item"),
    cart="carts",
    item="menu_items",
    qty=Integer,
    price=Integer,
)
Order = model(
    "orders", ("pool",), pool="pools", status=String, start=Integer, seed=Integer
)
Payment = model(
    "payments",
    ("member",),
    member="participants",
    order="orders",
    amount=Integer,
    saved=Integer,
    pin=String,
    collected=Integer,
    fee=Integer,
)
Detail = model(
    "order_items",
    member="participants",
    item="menu_items",
    qty=Integer,
    price=Integer,
    name=String,
)
Pass = model(
    "subscriptions",
    student="users",
    restaurant="restaurants",
    credits=Integer,
    count=Integer,
    expires=Integer,
    cost=Integer,
)
Use = model(
    "redemptions",
    ("subscription", "slot"),
    subscription="subscriptions",
    slot=Integer,
    pool="pools",
    value=Integer,
)
Reward = model(
    "rewards", ("student", "reason"), student="users", reason=String, points=Integer
)
Referral = model("referrals", ("friend",), student="users", friend="users")
Booking = model(
    "bookings",
    student="users",
    restaurant="restaurants",
    size=Integer,
    occasion=String,
    total=Integer,
    slot=Integer,
)
Survey = model("surveys", answers=JSON, seed=Integer)
Feedback = model("feedback", survey="surveys", note=String)
Settings = model(
    "settings",
    delivery=Integer,
    platform=Integer,
    tax=Integer,
    minimum=Integer,
    completion=Integer,
    sharing=Integer,
    referral=Integer,
    credit=Integer,
)
Revision = model("schema_revisions", ("number",), number=Integer)
Voucher = model("vouchers", student="users", payment="payments", value=Integer)
Recovery = model(
    "password_resets", ("student",), student="users", digest=String, expires=Integer
)
CampusInfo = model(
    "campus_info",
    ("campus",),
    campus="colleges",
    city=String,
    state=String,
    active=Integer,
)
CampusRequest = model("campus_requests", name=String, city=String, state=String)
Coverage = model(
    "coverage", ("campus", "restaurant"), campus="colleges", restaurant="restaurants"
)
FoodInfo = model(
    "food_info",
    ("item",),
    item="menu_items",
    category=String,
    ingredients=String,
    description=String,
    image=Integer,
    prep=Integer,
    tags=String,
)
demo = os.getenv("DEMO", "1" if sqlite else "0") == "1"


def check(ok, msg="Unavailable", status=400):
    if not ok:
        raise HTTPException(status, msg)


def add(s, t, **kw):
    x = t(**kw)
    s.add(x)
    s.flush()
    return x


def rows(s, t, **kw):
    return s.query(t).filter_by(**kw).all()


def one(s, t, **kw):
    return s.query(t).filter_by(**kw).first()


def get(s, t, i):
    x = s.get(t, i)
    check(x, "Record not found", 404)
    return x


def data(x, *exclude):
    return {
        c.name: getattr(x, c.name) for c in x.__table__.columns if c.name not in exclude
    }


def hashed(p):
    salt = secrets.token_hex(16)
    return "s2:" + salt + ":" + derive(p, salt, 32768)


def derive(password, salt, n):
    return hashlib.scrypt(
        password.encode(), salt=salt.encode(), n=n, r=8, p=1, maxmem=64 * 1024 * 1024
    ).hex()


def account(s, name, email, password, campus=1, role="student", verified=1, ref=0):
    u = add(
        s,
        User,
        name=name,
        email=email,
        password=hashed(password),
        campus=campus,
        role=role,
        verified=verified,
        veg=0,
        ref=ref,
    )
    add(s, Budget, student=u.id, monthly=None, daily=None)
    return u


def begin(s):
    """Serialize the demo checkout and deadline sweeper across workers."""
    if sqlite:
        s.execute(text("BEGIN IMMEDIATE"))
    else:
        s.execute(text("SELECT pg_advisory_xact_lock(84732)"))


def db():
    with Session(engine) as s:
        begin(s)
        settle(s)
        s.commit()
        begin(s)
        yield s
        s.commit()


database = Depends(db)


def current(s, r):
    user = (
        one(
            s,
            User,
            token=hashlib.sha256(r.cookies.get("campus", "").encode()).hexdigest(),
        )
        if r.cookies.get("campus")
        else None
    )

    if user and (not user.verified or user.email.endswith("@campus.demo")):
        return None
    return user


def auth(s, r, role=None):
    u = current(s, r)
    check(u and u.expires > now(), "Sign in first", 401)
    check(not role or u.role == role, "Access denied", 403)
    return u


class Input(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=False, allow_inf_nan=False
    )
    id: int = 0
    value: int = Field(0, ge=-1, le=10000000)
    point: int = 0
    slot: int = Field(0, ge=0, le=9999999999)
    name: str = Field("", max_length=100)
    code: str = Field("", max_length=100)
    email: str = Field("", max_length=254)
    password: str = Field("", max_length=128)
    kind: str = Field("", max_length=40)
    item: int = 0
    capacity: int = Field(0, ge=0, le=50)
    late: bool | None = None
    remember: bool = False
    new_password: str = Field("", max_length=128)
    confirm: str | None = Field(None, max_length=128)
    city: str = Field("", max_length=90)
    state: str = Field("", max_length=90)

    @field_validator("name", "code", "email", "kind", "city", "state")
    @classmethod
    def clean(cls, v):
        return v.strip()

    flags: list[int] = Field(default_factory=list, max_length=20)
    answers: list[str] = Field(default_factory=list, max_length=12)


limits = {}
fixture_reset = None


def limit(r):
    minute = now() // 60
    for old in list(limits):
        if old[1] != minute:
            limits.pop(old, None)
    client = r.client.host if r.client else "unknown"
    key = (r.headers.get("x-campus-client", client) if production else client, minute)
    limits[key] = limits.get(key, 0) + 1
    check(limits[key] <= 50, "Try again in one minute", 429)


def matches(u, password):
    stored = u.password or ""
    if not re.fullmatch(r"(?:s2:)?[0-9a-f]{32}:[0-9a-f]{128}", stored):
        return False
    salt, digest = stored.split(":")[-2:]
    return hmac.compare_digest(
        digest, derive(password, salt, 32768 if stored.startswith("s2:") else 16384)
    )


def replace_password(s, u, password):
    u.password = hashed(password)
    u.token = u.pin = None
    u.expires = 0
    recovery = one(s, Recovery, student=u.id)
    if recovery:
        s.delete(recovery)


def address(value):
    try:
        return validate_email(
            value.strip().lower(), check_deliverability=False
        ).normalized
    except EmailNotValidError:
        raise HTTPException(400, "Enter a valid email address") from None


@app.post("/auth/{action}")
def login(action: str, b: Input, r: Request, response: Response, s: Session = database):
    limit(r)
    check(
        action in ("register", "login", "logout", "change", "request-college"),
        "Unsupported authentication action",
    )
    email = address(b.email) if action in ("register", "login") else ""
    check(not email.endswith("@campus.demo"), "Demo accounts are disabled")
    u = one(s, User, email=email) if email else None
    response.headers["Cache-Control"] = "no-store"
    if action == "request-college":
        check(b.name and b.city and b.state, "Enter college, city and state")
        if not one(s, CampusRequest, name=b.name, city=b.city, state=b.state):
            add(s, CampusRequest, name=b.name, city=b.city, state=b.state)
        return {}
    if action == "change":
        u = auth(s, r)
        check(matches(u, b.password), "Current password is incorrect", 401)
        check(
            len(b.new_password) >= 8
            and b.new_password.strip()
            and b.confirm == b.new_password,
            "Use 8+ characters and matching passwords",
        )
        replace_password(s, u, b.new_password)
        s.commit()
        response.delete_cookie(
            "campus",
            secure=production or r.url.scheme == "https" or os.getenv("SECURE") == "1",
            httponly=True,
            samesite="lax",
        )
        return {"changed": True}
    if action == "logout":
        u = current(s, r)
        if u:
            u.token = None
        response.delete_cookie(
            "campus",
            secure=production or r.url.scheme == "https" or os.getenv("SECURE") == "1",
            httponly=True,
            samesite="lax",
        )
        return {}
    if action == "register":
        check(b.name, "Enter your full name")
        check(
            b.id and s.get(College, b.id) and active_campus(s, b.id),
            "Choose an active college",
        )
        check(
            len(b.password) >= 8 and b.password.strip(),
            "Use a password of at least eight characters",
        )
        check(b.confirm == b.password, "Passwords do not match")
        check(
            not u,
            "Email already registered. Sign in with the original password to resume.",
            409,
        )
        if b.value:
            friend = s.get(User, b.value)
            check(
                friend and friend.verified and friend.role == "student",
                "Invalid referral",
            )
        u = account(s, b.name, email, b.password, b.id, ref=b.value)
    else:
        check(u and matches(u, b.password), "Incorrect email or password", 401)
        if not u.verified:
            check(
                u.role == "student" and active_campus(s, u.campus),
                "Contact a campus administrator",
                403,
            )
            u.verified = 1
            u.pin = None
        if not u.password.startswith("s2:"):
            u.password = hashed(b.password)
    if u.ref and not one(s, Referral, friend=u.id):
        add(s, Referral, student=u.ref, friend=u.id)
        award(s, u.ref, "Referral " + str(u.id), get(s, Settings, 1).referral)
    previous = current(s, r)
    if previous and previous.id != u.id:
        previous.token = None
    token = secrets.token_urlsafe(32)
    u.token = hashlib.sha256(token.encode()).hexdigest()
    lifetime = 2592000 if b.remember else 86400
    u.expires = now() + lifetime
    role = u.role
    s.commit()
    response.set_cookie(
        "campus",
        token,
        httponly=True,
        samesite="lax",
        secure=production or r.url.scheme == "https" or os.getenv("SECURE") == "1",
        max_age=lifetime if b.remember else None,
    )
    return {"role": role}


def award(s, i, reason, n):
    if not one(s, Reward, student=i, reason=reason):
        add(s, Reward, student=i, reason=reason, points=n)


def capacity(s, p):
    bound = one(s, PoolLimit, pool=p.id)
    return bound.places if bound else get(s, Shop, p.restaurant).capacity


def join(s, p, i):
    m = one(s, Member, pool=p.id, student=i)
    if m:
        return m
    check(
        len(rows(s, Member, pool=p.id)) < capacity(s, p),
        "Room full",
        409,
    )
    m = add(s, Member, pool=p.id, student=i, ready=0)
    add(s, Cart, member=m.id)
    return m


def room(s, i, restaurant, point, kind, minutes=15, slot=0, seed=0, places=0):
    check(
        get(s, Shop, restaurant).available
        and covered(s, get(s, User, i).campus, restaurant)
        and get(s, Point, point).campus == get(s, User, i).campus
    )
    check(kind in ["Pool", "Group", "Solo", "Pass"] and 1 <= minutes <= 120)
    check(
        not slot or now() < slot < now() + 2678400,
        "Select a future time within 31 days",
    )
    maximum = get(s, Shop, restaurant).capacity
    check(
        not places or (kind in ("Group", "Pool") and 2 <= places <= maximum),
        f"Select 2 to {maximum} participants",
    )
    p = add(
        s,
        Pool,
        host=i,
        restaurant=restaurant,
        point=point,
        kind=kind,
        deadline=now() + minutes * 60,
        scheduled=slot,
        code=secrets.token_hex(8).upper(),
        status="Open",
        seed=seed,
    )
    if kind in ("Group", "Pool") and not seed:
        add(s, PoolLimit, pool=p.id, places=places or maximum)
    join(s, p, i)
    return p


def lines(s, m):
    return rows(s, Line, cart=one(s, Cart, member=m.id).id)


def food(s, m):
    return sum(l.price * l.qty for l in lines(s, m))


def price(d):
    return d.price - (d.offer if d.until > now() else 0)


def change(s, p, m, d, n):
    check(
        not m.ready
        and d.restaurant == p.restaurant
        and (d.available or n < 0)
        and n in [-1, 1],
        "Cart locked or wrong restaurant",
    )
    c = one(s, Cart, member=m.id)
    l = one(s, Line, cart=c.id, item=d.id)
    if not l:
        l = add(s, Line, cart=c.id, item=d.id, qty=0, price=price(d))
    l.qty += n
    check(0 <= l.qty <= 30, "Quantity must be 0–30")
    if not l.qty:
        s.delete(l)
    s.flush()


def quote(cfg, total, n, index=0):
    fee = cfg.delivery // n + int(index < cfg.delivery % n)
    return total + fee + cfg.platform + (
        total * cfg.tax + 50
    ) // 100, cfg.delivery - fee


def close(s, p, seed=0):
    """Snapshot confirmed contributions under the transaction lock."""
    if not get(s, Shop, p.restaurant).available:
        p.status = "Cancelled"
        return
    members = sorted(
        [
            m
            for m in rows(s, Member, pool=p.id)
            if m.ready and all(get(s, Item, l.item).available for l in lines(s, m))
        ],
        key=lambda m: m.id,
    )
    if not members:
        p.status = "Expired"
        return
    cfg = get(s, Settings, 1)
    p.status = "Ordered"
    o = add(
        s, Order, pool=p.id, status="Placed", start=max(now(), p.scheduled), seed=seed
    )
    pins = set()
    for j, m in enumerate(members):
        pin = str(secrets.randbelow(900000) + 100000)
        while pin in pins:
            pin = str(secrets.randbelow(900000) + 100000)
        pins.add(pin)
        total, saved = quote(cfg, food(s, m), len(members), j)
        if p.kind == "Pass":
            total = saved = 0
        pay = add(
            s,
            Payment,
            member=m.id,
            order=o.id,
            amount=total,
            saved=saved,
            fee=cfg.platform if total else 0,
            collected=0,
            pin=pin,
        )
        coupon = one(s, Voucher, student=m.student, payment=None)
        if total and coupon and not seed:
            pay.amount = max(0, total - coupon.value)
            coupon.payment = pay.id
        for l in lines(s, m):
            add(
                s,
                Detail,
                member=m.id,
                item=l.item,
                name=get(s, Item, l.item).name,
                qty=l.qty,
                price=l.price,
            )


def settle(s):
    """Advance elapsed demo time on requests. Never charge an unattended sample pool."""
    for p in s.query(Pool).filter(Pool.status == "Open", Pool.deadline <= now()).all():
        if (
            demo
            and p.seed
            and all(
                get(s, User, m.student).email.endswith("@campus.demo")
                for m in rows(s, Member, pool=p.id)
            )
        ):
            p.status = "Expired"
            shop = get(s, Shop, p.restaurant)
            if shop.available and covered(s, get(s, Point, p.point).campus, shop.id):
                clone = room(
                    s,
                    p.host,
                    p.restaurant,
                    p.point,
                    "Pool",
                    max(1, min(120, (p.deadline - p.created) // 60)),
                    seed=1,
                )
                for m in rows(s, Member, pool=p.id)[: shop.capacity - 1]:
                    copy = join(s, clone, m.student)
                    for l in lines(s, m):
                        dish = get(s, Item, l.item)
                        if dish.available:
                            change(s, clone, copy, dish, 1)
                    copy.ready = int(food(s, copy) > 0)
        else:
            close(s, p)
    for o in s.query(Order).filter(
        Order.status.in_(["Placed", "Preparing", "On the way"]), Order.start <= now()
    ):
        o.status = ["Placed", "Preparing", "On the way", "Ready"][
            max(
                ["Placed", "Preparing", "On the way"].index(o.status),
                min(3, (now() - o.start) // 10),
            )
        ]


@app.post("/student/{action}")
def student(action: str, b: Input, r: Request, s: Session = database):
    u = auth(s, r, "student")
    i = u.id
    cfg = get(s, Settings, 1)
    if action == "create":
        check(b.kind != "Pass")
        p = room(s, i, b.id, b.point, b.kind, b.value or 15, b.slot, places=b.capacity)
        if b.item:
            change(s, p, join(s, p, i), get(s, Item, b.item), 1)
        return {"id": p.id, "code": p.code if p.kind in ("Pool", "Group") else ""}
    if action == "cancel":
        pay = get(s, Payment, b.id)
        o = get(s, Order, pay.order)
        m = get(s, Member, pay.member)
        p = get(s, Pool, m.pool)
        check(
            m.student == i and p.kind == "Solo" and o.status == "Placed",
            "Only placed solo orders can be cancelled",
        )
        o.status = "Cancelled"
        coupon = one(s, Voucher, payment=pay.id)
        if coupon:
            coupon.payment = None
        return {}
    if action == "collect":
        limit(r)
        pay = get(s, Payment, b.id)
        o = get(s, Order, pay.order)
        check(
            get(s, Member, pay.member).student == i
            and o.status == "Ready"
            and not pay.collected
            and pay.pin == b.code,
            "Check pickup code and status",
        )
        pay.collected = 1
        award(s, i, "Order " + str(o.id), cfg.completion)
        if (
            sum(
                x.collected
                for x in s.query(Payment)
                .join(Member)
                .join(Order, Order.id == Payment.order)
                .filter(Member.student == i, Order.seed == 0)
            )
            >= 3
        ):
            award(s, i, "Three pickups", cfg.completion)
        if pay.saved:
            award(s, i, "Pool " + str(o.id), cfg.sharing)
        if all(x.collected for x in rows(s, Payment, order=o.id)):
            o.status = "Collected"
        return {}
    if action not in ["join", "leave", "change", "confirm", "finish"]:
        return extra(s, u, action, b)
    if b.code:
        limit(r)
        check(
            action == "join"
            and not b.id
            and re.fullmatch(r"(?:[A-F0-9]{10}|[A-F0-9]{16})", b.code.upper()),
            "Invalid invitation code",
            400,
        )
    p = one(s, Pool, code=b.code.upper()) if b.code else get(s, Pool, b.id)
    check(
        p
        and p.status == "Open"
        and p.deadline > now()
        and get(s, Point, p.point).campus == u.campus,
        "Room closed or unavailable",
        409,
    )
    shop = get(s, Shop, p.restaurant)
    if action == "join":
        check(shop.available and covered(s, u.campus, shop.id), "Restaurant closed")
        check(p.kind == "Pool" or (p.kind == "Group" and b.code), "Use a group code")
        check(not one(s, Member, pool=p.id, student=i), "Already joined this cart", 409)
        m = join(s, p, i)
        if b.item:
            change(s, p, m, get(s, Item, b.item), 1)
        return {"id": p.id}
    m = one(s, Member, pool=p.id, student=i)
    check(m, "Join first", 403)
    if action == "change":
        change(s, p, m, get(s, Item, b.item), b.value)
    if action == "leave":
        for l in lines(s, m):
            s.delete(l)
        s.flush()
        s.delete(one(s, Cart, member=m.id))
        s.flush()
        s.delete(m)
        s.flush()
        others = rows(s, Member, pool=p.id)
        if not others:
            p.status = "Cancelled"
        elif p.host == i:
            p.host = others[0].student
    if action in ["confirm", "finish"]:
        if action == "confirm":
            check(
                not m.ready
                and food(s, m) >= max(1, cfg.minimum)
                and shop.available
                and all(get(s, Item, l.item).available for l in lines(s, m)),
                "Already confirmed, unavailable or below minimum",
                409,
            )
            m.ready = 1
        members = rows(s, Member, pool=p.id)
        ready = all(x.ready for x in members)
        if action == "finish":
            check(i == p.host and ready, "Host can finish once everyone confirms")
        if ready and (
            p.kind == "Solo" or action == "finish" or len(members) >= capacity(s, p)
        ):
            close(s, p)
    return {"id": p.id, "status": p.status}


def seed(s):
    for name, domain in [
        ("GL Bajaj Institute, Greater Noida", "glbitm.ac.in"),
        ("IIT Delhi", "iitd.ac.in"),
        ("BITS Pilani", "pilani.bits-pilani.ac.in"),
    ]:
        c = add(s, College, name=name, domain=domain)
        for title, note in zip(
            [
                "Main Gate",
                "Hostel A",
                "Library",
                "Academic Block",
                "Cafeteria",
                "Delivery Zone",
            ],
            [
                "Security desk",
                "Outside entrance",
                "East steps",
                "Block B lobby",
                "Side counter",
                "Bay 2",
            ],
        ):
            add(s, Point, campus=c.id, name=title, note=note)
    add(
        s,
        Settings,
        delivery=60,
        platform=4,
        tax=5,
        minimum=30,
        completion=10,
        sharing=5,
        referral=20,
        credit=85,
    )
    for j, name in enumerate(
        [
            "Aarav",
            "Diya",
            "Rohan",
            "Ananya",
            "Kabir",
            "Isha",
            "Dev",
            "Meera",
            "Aryan",
            "Tara",
        ]
    ):
        alias = ["student", "partner", "admin", "friend"][j] if j < 4 else name.lower()
        account(
            s,
            name,
            alias + "@campus.demo",
            secrets.token_urlsafe(48),
            role=alias if j in [1, 2] else "student",
        )
    for j, line in enumerate(
        """Biryani Junction|Hyderabadi|Chicken Dum Biryani,Paneer Biryani,Veg Pulao,Egg Biryani,Biryani Combo
Bun Theory|American|Crispy Chicken Burger,Aloo Tikki Burger,Paneer Burger,Cheese Burger,Burger Combo
Pizza District|Italian|Paneer Tikka Pizza,Margherita,Corn Pizza,Chicken Pizza,Pizza Combo
Momo Street|Tibetan|Steamed Veg Momos,Chicken Momos,Paneer Momos,Fried Momos,Momo Combo
Ghar Ki Thali|North Indian|Mini Thali,Rajma Rice,Dal Thali,Paneer Thali,Thali Combo
Wok Society|Chinese|Hakka Noodles,Chilli Garlic Noodles,Chicken Noodles,Fried Rice,Wok Combo
Dosa Express|South Indian|Masala Dosa,Idli,Plain Dosa,Onion Dosa,Dosa Combo
Roll Republic|Street food|Paneer Roll,Egg Roll,Chicken Roll,Veg Roll,Roll Combo
Bowl & Bean|Healthy|Chana Bowl,Sprouts Bowl,Tofu Bowl,Chicken Bowl,Protein Combo
Paratha House|North Indian|Aloo Paratha,Gobi Paratha,Paneer Paratha,Methi Paratha,Paratha Combo
Toast Club|Cafe|Grilled Cheese,Veg Toast,Chicken Toast,Paneer Toast,Toast Combo
Pasta Lane|Italian|Alfredo Penne,Masala Pasta,Chicken Penne,Red Sauce Pasta,Pasta Combo""".splitlines()
    ):
        name, cuisine, menu = line.split("|")
        shop = add(
            s,
            Shop,
            name=name,
            cuisine=cuisine,
            owner=2 if j == 0 else None,
            rating=[45, 43, 46, 44][j % 4],
            capacity=[5, 4, 6, 5][j % 4],
            eta=15 + j % 5 * 5,
            available=1,
        )
        for k, dish in enumerate(menu.split(",")):
            add(
                s,
                Item,
                restaurant=shop.id,
                name=dish,
                price=[109, 49, 89, 99, 139][k] - j % 3 * 5,
                veg=int(not re.search("Chicken|Egg", dish)),
                protein=int(
                    bool(re.search("Chicken|Paneer|Egg|Tofu|Chana|Protein", dish))
                ),
                available=1,
                offer=10 if k in [0, 1, 4] else 0,
                until=now() + 2592000,
            )
    for j in range(8):
        p = room(s, 4, j + 1, [2, 1, 3, 4][j % 4], "Pool", 7 + j * 3, seed=1)
        for i in range(4, 3 + get(s, Shop, j + 1).capacity):
            m = join(s, p, i)
            change(s, p, m, get(s, Item, 1 + j * 5), 1)
            m.ready = 1
    p = room(s, 1, 1, 1, "Solo", seed=1)
    p.deadline = now() - 10
    p.status = "Expired"
    for j in range(1, 5):
        p = room(s, 1, j, 1, "Solo", seed=1)
        m = join(s, p, 1)
        change(s, p, m, get(s, Item, j * 5), 1)
        m.ready = 1
        close(s, p, 1)
        o = one(s, Order, pool=p.id)
        o.status = "Collected"
        pay = one(s, Payment, order=o.id)
        pay.collected = 1
        pay.created -= 86400 * j
        o.created = pay.created
    add(
        s,
        Pass,
        student=1,
        restaurant=1,
        credits=5,
        count=5,
        expires=now() + 604800,
        cost=425,
        created=now() - 86400,
    )
    for n in range(3):
        add(
            s,
            Survey,
            answers=[
                str(2000 + n * 500),
                "Weekly",
                ["Delivery fees", "Prices", "Delivery fees"][n],
                "Yes",
                "Yes",
                "₹75–99",
                "Maybe",
                "Library",
                "Rarely",
                "Synthetic example",
            ],
            seed=1,
        )


def active_campus(s, i):
    info = one(s, CampusInfo, campus=i)
    return not info or info.active


def covered(s, campus, restaurant):
    return active_campus(s, campus) and (
        not one(s, CampusInfo, campus=campus)
        or one(s, Coverage, campus=campus, restaurant=restaurant)
    )


def describe(s, x, image):
    meta = one(s, FoodInfo, item=x.id) or add(s, FoodInfo, item=x.id)
    meta.image = image
    meta.category, base = catalogue.details[image - 1].split(":")
    meta.ingredients = " ".join(dict.fromkeys((x.name.lower() + " " + base).split()))
    meta.description = f"{x.name} · {base.replace(' ', ', ')}"
    meta.tags = (
        "spicy"
        if re.search(
            "Chilli|Spicy|Schezwan|Kadai|Tandoori|Peri|Andhra", x.name, re.IGNORECASE
        )
        else "classic"
    )
    meta.prep = 5 if 29 <= image <= 41 else 8 + x.id % 10


def setup_campus(s, c, city, state):
    add(s, CampusInfo, campus=c.id, city=city, state=state, active=1)
    if not one(s, Point, campus=c.id):
        for point in ["Main Gate", "Library", "Hostel A"]:
            add(s, Point, campus=c.id, name=point, note="Demo pickup")
    for shop in rows(s, Shop):
        if c.id == 1 or shop.id <= 12 or (shop.id + c.id) % 4:
            s.add(Coverage(campus=c.id, restaurant=shop.id))


def extend_demo(s):
    if one(s, Revision, number=3):
        return
    for x in rows(s, Item):
        image = {3: 23, 22: 14, 32: 26}.get(x.id, min(x.restaurant, 12))
        describe(s, x, image)
    for j, line in enumerate(catalogue.menus.splitlines()):
        name, cuisine, menu = line.split("|")
        shop = one(s, Shop, name=name) or add(
            s,
            Shop,
            name=name,
            cuisine=cuisine,
            rating=41 + j % 7,
            eta=18 + j % 15,
            capacity=6,
            available=1,
        )
        for k, dish in enumerate(menu.split(",")):
            if dish[0].isdigit():
                prefix, dish = dish.split(" ", 1)
                image = int(prefix)
            if one(s, Item, name=dish):
                continue
            meat = bool(re.search("Chicken|Egg|Hyderabadi|Andhra|Mutton", dish))
            cost = (
                (39 if image in (18, 19, 30, 34, 37, 43, 44) else 59)
                + 10 * (k % 5)
                + 30 * meat
            )
            x = add(
                s,
                Item,
                restaurant=shop.id,
                name=dish,
                price=cost,
                veg=int(not meat),
                available=1,
                protein=int(
                    meat or bool(re.search("Paneer|Tofu|Sprout|Protein|Chickpea", dish))
                ),
                offer=5 if k % 3 == 0 else 0,
                until=now() + 2592000,
            )
            describe(s, x, image)
    for c in rows(s, College):
        setup_campus(
            s,
            c,
            *{
                1: ("Greater Noida", "Uttar Pradesh"),
                2: ("New Delhi", "Delhi"),
                3: ("Pilani", "Rajasthan"),
            }.get(c.id, ("", "")),
        )
    for line in catalogue.locations.splitlines():
        city, state, names = line.split("|")
        for name in names.split(";"):
            if not one(s, College, name=name):
                c = add(s, College, name=name)
                c.domain = f"campus{c.id}.example"
                setup_campus(s, c, city, state)
    add(s, Revision, number=3)


def init_hours(s):
    if not one(s, Revision, number=6):
        for x in rows(s, Shop):
            add(
                s,
                Hours,
                restaurant=x.id,
                late=int(
                    demo
                    and x.name
                    in {"Biryani Junction", "Bun Theory", "Momo Street", "Wok Society"}
                ),
            )
        add(s, Revision, number=6)


def migrate():
    with Session(engine) as s:
        begin(s)
        Base.metadata.create_all(s.connection())
        if (
            demo
            and one(s, College)
            and not one(s, User, email="admin@campus.demo")
            and not one(s, Revision, number=4)
        ):
            raise RuntimeError("Use a separate empty database for DEMO=1")
        if demo and not one(s, College):
            if any(one(s, t) for t in (User, Settings, Shop, Revision)):
                raise RuntimeError("Refusing to seed a nonempty installation")
            seed(s)
        if not demo and not one(s, Settings):
            add(
                s,
                Settings,
                delivery=60,
                platform=4,
                tax=5,
                minimum=30,
                completion=10,
                sharing=5,
                referral=20,
                credit=85,
            )
        if demo and not one(s, Revision, number=2):
            sample = s.get(Pass, 1)
            if sample and sample.student == 1 and sample.cost == 425:
                sample.created = min(sample.created, now() - 86400)
            for x in rows(s, Item):
                if x.id <= 60 and x.name.endswith("Combo") and not x.offer:
                    x.offer = 10
            add(s, Revision, number=2)
        if demo:
            extend_demo(s)
        if not one(s, Revision, number=4):
            for u in rows(s, User):
                if u.email.endswith("@campus.demo"):
                    u.token = None

                if not u.verified:
                    u.pin = None
                    u.expires = 0
            add(s, Revision, number=4)
        if not one(s, Revision, number=5):
            for u in rows(s, User):
                if not u.verified or u.email.endswith("@campus.demo"):
                    u.token = u.pin = None
                    u.expires = 0
            for recovery in rows(s, Recovery):
                recovery.digest = None
                recovery.expires = 0
            add(s, Revision, number=5)
        init_hours(s)
        s.commit()


@app.get("/state")
def state(r: Request, response: Response, campus: int = 1, s: Session = database):
    response.headers["Cache-Control"] = "private, no-store"
    u = current(s, r)
    if u and u.expires <= now():
        u = None
    if u:
        campus = u.campus
    i = u.id if u else 0
    role = u.role if u else ""
    cfg = get(s, Settings, 1)
    campuses = {x.campus: x for x in rows(s, CampusInfo)}
    enabled = active_campus(s, campus)
    # Keep names for existing order history, even when new orders are disabled.
    ids = (
        {x.restaurant for x in rows(s, Coverage, campus=campus)}
        if enabled or u
        else set()
    )
    shops = [
        x
        for x in rows(s, Shop)
        if x.id in ids
        or role in ("admin", "partner")
        or campus not in campuses
        and s.get(College, campus)
    ]
    late_ids = {h.restaurant for h in rows(s, Hours, late=1)}
    visible = {x.id for x in shops}
    metadata = {x.item: x for x in rows(s, FoodInfo)}
    images = {
        x.restaurant: metadata[x.id].image
        for x in reversed(rows(s, Item))
        if x.id in metadata
    }
    mine = [x.id for x in shops if x.owner == i]
    out = {
        "demo": demo,
        "resetEnabled": not production and fixture_reset is not None,
        "serverTime": now(),
        "me": dict(
            data(u, "password", "pin", "token", "verified"),
            emailVerified=False,
            collegeVerified=False,
        )
        if u
        else None,
        "colleges": [
            dict(
                data(c),
                **(
                    data(campuses[c.id], "id", "campus", "created")
                    if c.id in campuses
                    else {"active": 1}
                ),
                title="GL Bajaj Institute of Technology and Management"
                if c.id == 1 and c.name.startswith("GL Bajaj Institute,")
                else c.name,
            )
            for c in rows(s, College)
            if role == "admin"
            or c.id not in campuses
            or campuses[c.id].active
            or (u and u.campus == c.id)
        ],
        "requests": rows(s, CampusRequest) if role == "admin" else [],
        "points": rows(s, Point, campus=campus),
        "shops": [
            dict(
                data(x),
                image=images.get(x.id, 5),
                late=x.id in late_ids,
                available=x.available if enabled or role in ("admin", "partner") else 0,
            )
            for x in shops
        ],
        "items": [
            dict(
                data(x),
                net=price(x),
                **(
                    data(metadata[x.id], "id", "item", "created")
                    if x.id in metadata
                    else {"image": 5}
                ),
            )
            for x in rows(s, Item)
            if x.restaurant in visible
            and ((enabled and x.available) or x.restaurant in mine)
        ],
        "settings": cfg,
        "pools": [],
        "orders": [],
    }
    for p in sorted(
        rows(s, Pool, status="Open"), key=lambda p: (not p.seed, p.restaurant)
    ):
        if p.restaurant not in visible or get(s, Point, p.point).campus != campus:
            continue
        members = rows(s, Member, pool=p.id)
        inside = any(m.student == i for m in members)
        if not inside and (
            not enabled
            or p.kind != "Pool"
            or not get(s, Shop, p.restaurant).available
            or len(members) >= capacity(s, p)
        ):
            continue
        group = []
        for j, m in enumerate(sorted(members, key=lambda x: x.id)):
            if not inside:
                group.append({"name": f"Student {j + 1}"})
                continue
            total, saved = quote(cfg, food(s, m), len(members), j)
            group.append(
                {
                    "student": m.student,
                    "name": get(s, User, m.student).name,
                    "ready": m.ready,
                    "total": total,
                    "saved": saved,
                    "food": food(s, m),
                    "lines": lines(s, m) if inside else [],
                }
            )
        out["pools"].append(
            dict(
                data(p, "code", *([] if inside else ["host"])),
                capacity=capacity(s, p),
                estimatedSaving=quote(
                    cfg,
                    0,
                    len(members) + int(not inside),
                    next(
                        (
                            j
                            for j, m in enumerate(sorted(members, key=lambda m: m.id))
                            if m.student == i
                        ),
                        len(members),
                    ),
                )[1],
                code=p.code if inside else "",
                inside=inside,
                members=group,
            )
        )
    if not u:
        return out
    for pay in s.query(Payment).order_by(Payment.id.desc()):
        m = get(s, Member, pay.member)
        p = get(s, Pool, m.pool)
        if not (m.student == i or role == "admin" or p.restaurant in mine):
            continue
        o = get(s, Order, pay.order)
        point = get(s, Point, p.point)
        out["orders"].append(
            dict(
                data(pay, "pin"),
                pin=pay.pin if i == m.student else "",
                student=m.student,
                restaurant=p.restaurant,
                kind=p.kind,
                status=o.status,
                start=o.start,
                seed=o.seed,
                point=point,
                lines=rows(s, Detail, member=m.id),
            )
        )
    if role == "student":
        out["spend"] = expenses(s, i)
        coupons = rows(s, Voucher, student=i, payment=None)
        out["coupons"] = len(coupons)
        out["voucherValue"] = coupons[0].value if coupons else 0
        out["uses"] = [
            x for x in rows(s, Use) if get(s, Pass, x.subscription).student == i
        ]
    if role == "admin":
        out["points"] = rows(s, Point)
    out.update(
        budget=one(s, Budget, student=i),
        passes=rows(s, Pass, student=i),
        rewards=rows(s, Reward, student=i),
        bookings=[
            x for x in rows(s, Booking) if x.student == i or x.restaurant in mine
        ],
        leaders=sorted(
            [
                {
                    "name": x.name,
                    "points": sum(y.points for y in rows(s, Reward, student=x.id)),
                }
                for x in rows(s, User, campus=campus, role="student", verified=1)
            ],
            key=lambda x: -x["points"],
        )[:10],
    )
    if role != "student":
        out["leaders"] = []
    if role == "admin":
        out.update(
            surveys=rows(s, Survey),
            students=[
                data(x, "password", "token", "pin", "email")
                for x in rows(s, User, role="student", verified=1)
            ],
            subscriptions=[
                dict(data(x), seed=bool(demo and x.id == 1 and x.student == 1))
                for x in rows(s, Pass)
            ],
        )
    return out


IST = timezone(timedelta(hours=5, minutes=30))


def expenses(s, i):
    today = datetime.now(IST)
    start = today.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    events = []
    for pay in (
        s.query(Payment)
        .join(Member)
        .join(Order, Order.id == Payment.order)
        .filter(Member.student == i, Order.status.notin_(["Rejected", "Cancelled"]))
    ):
        events.append(
            {
                "created": pay.created,
                "amount": pay.amount,
                "category": get(s, Pool, get(s, Member, pay.member).pool).kind,
                "saved": pay.saved,
            }
        )
    events.extend(
        {"created": x.created, "amount": x.cost, "category": "Meal pass", "saved": 0}
        for x in rows(s, Pass, student=i)
    )
    month = [x for x in events if x["created"] >= start.timestamp()]
    total = lambda a: sum(x["amount"] for x in a)
    budget = one(s, Budget, student=i)
    daily = total(
        [
            x
            for x in month
            if datetime.fromtimestamp(x["created"], IST).date() == today.date()
        ]
    )
    remaining = budget.monthly - total(month) if budget.monthly is not None else None
    days = ((start + timedelta(days=32)).replace(day=1).date() - today.date()).days
    return {
        "remaining": remaining,
        "daily": daily,
        "month": total(month),
        "suggested": max(0, remaining // days) if remaining is not None else None,
        "days": days,
        "events": events,
        "saved": sum(x["saved"] for x in events),
    }


def extra(s, u, action, b):
    if action == "budget":
        x = one(s, Budget, student=u.id)
        check(b.value > 0 and 0 < b.id <= b.value, "Check spending limits")
        x.monthly = b.value
        x.daily = b.id
    elif action == "diet":
        u.veg = int(bool(b.value))
    else:
        return benefits(s, u, action, b)
    return {}


@app.post("/survey")
def survey(b: Input, r: Request, s: Session = database):
    limit(r)
    a = b.answers
    check(
        len(a) == 10
        and all(0 < len(t.strip()) <= 500 for t in a[:9])
        and len(a[9]) <= 500
        and a[0].isascii()
        and a[0].isdigit()
        and int(a[0]) <= 1000000,
        "Complete all survey questions",
    )
    x = add(s, Survey, answers=a, seed=0)
    if a[-1]:
        add(s, Feedback, survey=x.id, note=a[-1])
    return {"submitted": True}


@app.post("/recommend")
def recommend(b: Input, r: Request, s: Session = database):
    u = auth(s, r, "student")
    limit(r)
    check(b.name)
    campus_info = one(s, CampusInfo, campus=u.campus)
    ids = {c.restaurant for c in rows(s, Coverage, campus=u.campus)}
    shops = {
        x.id: x for x in rows(s, Shop, available=1) if x.id in ids or not campus_info
    }
    meta = {m.item: m for m in rows(s, FoodInfo)}
    items = [
        x
        for x in rows(s, Item, available=1)
        if x.restaurant in shops and (not campus_info or campus_info.active)
    ]
    docs = {}
    for x in items:
        m = meta.get(x.id)
        shop = shops[x.restaurant]
        doc = x.name + " " + shop.cuisine
        if m:
            doc += " " + f"{m.category} {m.description} {m.ingredients} {m.tags}"
        docs[x.id] = set(intent.words(doc))
    food_vocab = set().union(*docs.values())
    for x in items:
        docs[x.id].update(set(intent.words(shops[x.restaurant].name)) - food_vocab)
    check(all(len(h) <= 100 for h in b.answers), "Invalid conversation")
    terms, q, normalized = intent.resolve([*b.answers, b.name], docs)
    named = {shop.id for shop in shops.values() if shop.name.casefold() in q}
    if named:
        for x in items:
            if x.restaurant in named:
                docs[x.id].update(intent.words(shops[x.restaurant].name))
    amount, people, days = intent.allowance(q)
    budget = expenses(s, u.id)
    limits = one(s, Budget, student=u.id)
    balances = [
        v
        for v in [
            budget["remaining"],
            limits.daily - budget["daily"] if limits.daily is not None else None,
        ]
        if v is not None
    ]
    account_cap = max(0, min(balances)) if balances else None
    cap = amount // (people * days) if amount is not None else account_cap
    diets = re.findall(r"\b(?:veg|nonveg)\b", normalized)
    veg = u.veg or diets and diets[-1] == "veg"
    non = not u.veg and diets and diets[-1] == "nonveg"
    protein = "protein" in normalized
    late_ids = {h.restaurant for h in rows(s, Hours, late=1)}
    night = re.search("night|raat|रात", q)
    cheap = "cheap" in normalized or "affordable" in normalized
    savings = "sav" in normalized
    pools_only = "pool" in normalized or savings
    offers = re.search("deal|discount|offer", normalized)
    spicy = "spicy" in normalized
    cfg = get(s, Settings, 1)
    cards = []
    active = {}
    for p in rows(s, Pool, status="Open", kind="Pool"):
        if get(s, Point, p.point).campus != u.campus:
            continue
        membership = one(s, Member, pool=p.id, student=u.id)
        if membership and membership.ready:
            continue
        n = len(rows(s, Member, pool=p.id)) + int(not membership)
        if n <= capacity(s, p) and n > active.get(p.restaurant, (0, 0))[0]:
            active[p.restaurant] = (n, p.id)
    exact_over = False
    food_only = False
    for x in items:
        shop = shops[x.restaurant]
        if (
            (offers and price(x) >= x.price)
            or (spicy and "spicy" not in docs[x.id])
            or (pools_only and shop.id not in active)
            or (non and x.veg)
            or (veg and not non and not x.veg)
            or (protein and not x.protein)
            or (night and shop.id not in late_ids)
            or price(x) < cfg.minimum
        ):
            continue
        n, pid = active.get(shop.id, (1, 0))
        solo = quote(cfg, price(x), 1)[0]
        pooled, saved = quote(cfg, price(x), n)
        if (
            cap is not None
            and pooled > cap
            and terms <= docs[x.id]
            and (not named or shop.id in named)
        ):
            exact_over = True
            food_only |= price(x) <= cap
        if cap is None or pooled <= cap:
            cards.append(
                {
                    "id": x.id,
                    "name": x.name,
                    "price": price(x),
                    "restaurant": shop.name,
                    "restaurantId": shop.id,
                    "pool": pid,
                    "score": len(terms & docs[x.id]) + int(x.restaurant in named),
                    "delivery": cfg.delivery,
                    "tax": solo - price(x) - cfg.delivery - cfg.platform,
                    "platform": cfg.platform,
                    "solo": solo,
                    "pooled": pooled,
                    "saved": saved,
                    "point": get(s, Point, get(s, Pool, pid).point).name if pid else "",
                }
            )
    best = max((x["score"] for x in cards), default=0)
    alternative = best < len(terms) + int(bool(named))
    cards = [x for x in cards if x["score"] == best]
    cards.sort(
        key=lambda x: (
            -x["saved"] if savings else 0,
            x["pooled"] if cheap or (alternative and not best) else 0,
            not x["pool"],
            "hostel" in q and "Hostel" not in x["point"],
            x["restaurantId"],
            -x["pooled"],
        )
    )
    mode = "Local rules"
    key = os.getenv("OPENAI_API_KEY")
    if key and cards and not (cheap or savings):
        cards = cards[:20]
        import httpx

        s.commit()
        try:
            result = (
                httpx.post(
                    "https://api.openai.com/v1/chat/completions",
                    timeout=5,
                    headers={"Authorization": "Bearer " + key},
                    json={
                        "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {
                                "role": "system",
                                "content": "Rank menu IDs for the request. Return JSON with ids integer array.",
                            },
                            {"role": "user", "content": json.dumps([q, cards])},
                        ],
                    },
                )
                .raise_for_status()
                .json()
            )
            ids = json.loads(result["choices"][0]["message"]["content"])["ids"]
            if (
                isinstance(ids, list)
                and ids
                and all(type(i) is int and i in {x["id"] for x in cards} for i in ids)
                and len(set(ids)) == len(ids)
            ):
                cards.sort(key=lambda x: ids.index(x["id"]) if x["id"] in ids else 999)
                mode = "OpenAI ranking"
        except (ValueError, KeyError, TypeError, IndexError, httpx.HTTPError):
            pass
    return {
        "accountCap": account_cap,
        "requested": amount,
        "warning": account_cap is not None
        and (account_cap == 0 or (cap is not None and cap > account_cap)),
        "reason": ("fees" if food_only else "budget" if exact_over else "unavailable")
        if alternative or not cards
        else "",
        "alternative": alternative,
        "cards": cards[:6],
        "cap": cap,
        "mode": mode,
        "people": people,
        "days": days,
        "hindi": bool(re.search("[ऀ-ॿ]", b.name)),
    }


class Scenario(BaseModel):
    values: list[float] = Field(min_length=13, max_length=13)


@app.post("/simulate")
def simulate(b: Scenario):
    c, s, a, f, v, k, p, n, d, h, w, t, o = b.values
    check(
        all(0 <= x <= 1e8 for x in b.values) and n >= 1 and max(a, k, p) <= 100,
        "Check rates and pool size",
    )
    active = round(c * s * a / 100)
    volume = round(active * f)
    gov = volume * v
    commission = gov * k / 100
    grouped = round(volume * p / 100)
    runs = math.ceil(grouped / n)
    avoided = grouped - runs
    revenue = commission + volume * h
    base = revenue - volume * (d + w + t + o)
    return {
        "Active students": active,
        "Monthly orders": volume,
        "Gross order value": gov,
        "Commission": commission,
        "Revenue incl. fees": revenue,
        "Pool trips": runs,
        "Solo trips avoided": avoided,
        "Fulfilment reduction": avoided * d,
        "Student savings": avoided * d,
        "Individual margin": base,
        "Pool margin": base + avoided * d,
    }


def benefits(s, u, action, b):
    cfg = get(s, Settings, 1)
    if action in ("purchase", "book"):
        check(covered(s, u.campus, b.id))
    if action == "purchase":
        check(1 <= b.value <= 60 and get(s, Shop, b.id).available)
        check(
            any(price(x) <= 110 for x in rows(s, Item, restaurant=b.id, available=1)),
            "No eligible meals at this restaurant",
        )
        days = 7 if b.value <= 10 else 30
        add(
            s,
            Pass,
            student=u.id,
            restaurant=b.id,
            count=b.value,
            credits=b.value,
            cost=cfg.credit * b.value,
            expires=now() + 86400 * days,
        )
    elif action == "redeem":
        sub = get(s, Pass, b.id)
        dish = get(s, Item, b.item)
        check(
            sub.student == u.id
            and sub.credits > 0
            and now() < b.slot < sub.expires
            and dish.restaurant == sub.restaurant
            and price(dish) <= 110
            and dish.available,
            "Check credits, restaurant, time and pass eligibility",
        )
        check(
            not one(s, Use, subscription=sub.id, slot=b.slot),
            "Already redeemed for that time",
            409,
        )
        p = room(s, u.id, sub.restaurant, b.point, "Pass", slot=b.slot)
        m = join(s, p, u.id)
        change(s, p, m, dish, 1)
        m.ready = 1
        sub.credits -= 1
        add(
            s,
            Use,
            subscription=sub.id,
            slot=b.slot,
            pool=p.id,
            value=quote(cfg, price(dish), 1)[0],
        )
        close(s, p)
    elif action == "book":
        shop = get(s, Shop, b.id)
        check(
            shop.available
            and 2 <= b.value <= 250
            and now() < b.slot < now() + 7776000
            and b.name,
            "Choose a future event in 90 days",
        )
        combo = one(s, Item, restaurant=b.id, available=1, id=b.item)
        check(combo and "Combo" in combo.name)
        total = package(combo, b.value)
        check(total <= b.point, "Over event budget")
        add(
            s,
            Booking,
            student=u.id,
            restaurant=b.id,
            slot=b.slot,
            size=b.value,
            occasion=b.name,
            total=total,
        )
    elif action == "reward":
        balance = sum(x.points for x in rows(s, Reward, student=u.id))
        check(balance >= 50, "Earn 50 points first")
        add(s, Voucher, student=u.id, value=10)
        award(s, u.id, "₹10 demo voucher " + secrets.token_hex(4), -50)
    else:
        check(False, "Unknown action", 404)
    return {}


def package(combo, n):
    return price(combo) * n * (90 if n >= 6 else 100) // 100


@app.post("/partner/{action}")
def partner(action: str, b: Input, r: Request, s: Session = database):
    u = auth(s, r, "partner")
    shop = get(s, Shop, b.id)
    check(shop.owner == u.id, "Not your restaurant", 403)
    if action == "profile":
        check(
            b.name and 2 <= b.value <= 50 and 5 <= b.item <= 180,
            "Capacity 2–50 and ETA 5–180 minutes",
        )
        check(
            all(
                (
                    capacity(s, p)
                    if one(s, PoolLimit, pool=p.id)
                    else len(rows(s, Member, pool=p.id))
                )
                <= b.value
                for p in rows(s, Pool, restaurant=b.id, status="Open")
            ),
            "An open cart exceeds this capacity",
        )
        shop.name = b.name
        shop.eta = b.item
        shop.capacity = b.value
        shop.available = int(bool(b.point))
        if b.late is not None:
            hours = one(s, Hours, restaurant=shop.id) or add(
                s, Hours, restaurant=shop.id
            )
            hours.late = int(b.late)
    elif action == "menu":
        check(
            b.name
            and 0 < b.value <= 100000
            and 0 <= b.point < b.value
            and len(b.flags) == 3
            and all(x in (0, 1) for x in b.flags),
            "Check price and discount",
        )
        x = get(s, Item, b.item) if b.item else add(s, Item, restaurant=b.id)
        check(x.restaurant == b.id, "Not your menu", 403)
        if not b.flags[0] and b.item:
            locked = (
                s.query(Line)
                .join(Cart)
                .join(Member)
                .join(Pool)
                .filter(Line.item == x.id, Pool.status == "Open", Member.ready == 1)
                .first()
            )
            check(
                not locked,
                "A confirmed cart contains this item. Wait for checkout before unlisting.",
                409,
            )
        x.name = b.name
        x.price = b.value
        x.offer = b.point
        x.until = now() + 7 * 86400
        x.available, x.veg, x.protein = b.flags
        image = next(
            (
                i
                for i, t in enumerate(catalogue.details, 1)
                if t.split(":")[0].lower().rstrip("s") in b.name.lower()
            ),
            min(b.id, 12),
        )
        describe(s, x, image)
    elif action == "status":
        o = get(s, Order, b.item)
        p = get(s, Pool, o.pool)
        check(p.restaurant == shop.id, "Not your order", 403)
        options = {
            "Placed": ["Preparing", "Rejected"],
            "Preparing": ["On the way", "Rejected"],
            "On the way": ["Ready"],
            "Ready": ["Rejected"],
        }
        check(
            (b.name == "Rejected" or o.start <= now())
            and b.name in options.get(o.status, [])
            and not any(x.collected for x in rows(s, Payment, order=o.id)),
            "Order has progressed",
        )
        if b.name == "Rejected" and p.kind == "Pass":
            use = one(s, Use, pool=p.id)
            get(s, Pass, use.subscription).credits += 1
            s.delete(use)
        if b.name == "Rejected":
            for payment in rows(s, Payment, order=o.id):
                coupon = one(s, Voucher, payment=payment.id)
                if coupon:
                    coupon.payment = None
        o.status = b.name
    else:
        check(False)
    return {}


@app.post("/admin/{action}")
def admin(action: str, b: Input, r: Request, s: Session = database):
    auth(s, r, "admin")
    if action == "reset":
        check(
            not production and fixture_reset and b.code == "RESET",
            "Reset is disabled",
            403,
        )
        fixture_reset(s)
    elif action == "settings":
        cfg = get(s, Settings, 1)
        check(
            len(b.flags) == 8
            and all(0 <= v <= 10000 for v in b.flags)
            and b.flags[2] <= 100
            and b.flags[-1] > 0
        )
        for k, v in zip(
            [
                "delivery",
                "platform",
                "tax",
                "minimum",
                "completion",
                "sharing",
                "referral",
                "credit",
            ],
            b.flags,
        ):
            setattr(cfg, k, v)
    elif action == "point":
        check(b.name and b.code)
        get(s, College, b.id)
        x = get(s, Point, b.point) if b.point else add(s, Point, campus=b.id)
        check(x.campus == b.id)
        x.name = b.name
        x.note = b.code
    elif action == "college":
        domain = b.code.lower()
        check(
            b.name
            and re.fullmatch(r"[a-z0-9.-]+[.](?:ac[.]in|edu[.]in|example)", domain)
            and (demo or not domain.endswith(".example"))
            and not any(
                c.id != b.id
                and (c.domain == domain or c.name.casefold() == b.name.casefold())
                for c in rows(s, College)
            ),
            "Check college name and unique domain",
        )
        if b.id:
            c = get(s, College, b.id)
            c.name, c.domain = b.name, domain
            info = one(s, CampusInfo, campus=c.id)
            if not info:
                setup_campus(s, c, b.city, b.state)
                info = one(s, CampusInfo, campus=c.id)
            info.city, info.state, info.active = b.city, b.state, int(bool(b.value))
        else:
            c = add(s, College, name=b.name, domain=domain)
            setup_campus(s, c, b.city, b.state)
    else:
        check(False)
    return {}


if __name__ == "__main__":
    migrate()
