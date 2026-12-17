"use client";
import { Secret, ChangePassword, Picker } from "./access";
import { useState, useEffect, useRef } from "react";
import {
  Copy,
  Share2,
  MapPin,
  ChevronDown,
  GraduationCap,
  Users,
  ArrowRight,
  Clock3,
  Sparkles,
  ShoppingBag,
  Search,
  Star,
  TicketPercent,
  Wallet,
  Plus,
  House,
  ChevronRight,
  Check,
  Utensils,
  Menu,
} from "lucide-react";
import { motion } from "framer-motion";
import { api, State, RecordData, Dish, Pool, money, sum, date } from "./types";
import { Button } from "./ui/button";
import Tools from "./tools";
function navigate(to: string) {
  window.location.hash = to;
}
function Timer({ end }: { end: number }) {
  const [t, set] = useState(0);
  useEffect(() => {
    const tick = () => set(Math.max(0, end - Math.floor(Date.now() / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [end]);
  return (
    <span className="timer">
      <Clock3 size={15} />
      {String(Math.floor(t / 60)).padStart(2, "0")}:
      {String(t % 60).padStart(2, "0")}
    </span>
  );
}
function Photo({ id }: { id: number }) {
  return (
    <div
      className="photo"
      style={{ backgroundImage: "url(/" + id + ".webp)" }}
    />
  );
}
export default function App() {
  const authPending = useRef(false);
  const [selectedShop, selectShop] = useState<number>();
  const [state, set] = useState<State>(),
    [route, routeTo] = useState("Home"),
    [msg, toast] = useState(""),
    [q, query] = useState(""),
    [campus, choose] = useState(1),
    [filters, filter] = useState<RecordData>({}),
    [loading, busy] = useState(false);
  const [latest] = useState(() => {
    let counter = 0;
    return () => {
      const v = ++counter;
      return () => v === counter;
    };
  });
  function tell(s: string) {
    toast(s);
  }
  useEffect(() => {
    const t = setTimeout(() => toast(""), 3800);
    return () => clearTimeout(t);
  }, [msg]);
  async function refresh() {
    const valid = latest();
    const x = await api("state?campus=" + campus);
    if (valid()) set(x);
  }
  useEffect(() => {
    function routeChange() {
      let dest = "";
      try {
        dest = decodeURIComponent(location.hash.slice(1));
      } catch {
        tell("Invalid link. Returning home.");
      }
      if (
        dest.startsWith("Create") &&
        !/^Create\/\d+\/(Solo|Group|Pool)(\/\d+)?$/.test(dest)
      )
        dest = "Home";

      if (
        [
          "Room",
          "Orders",
          "Group cart",
          "Budget",
          "Rewards",
          "Meal passes",
          "Dining",
          "Create",
          "Campus AI",
        ].includes(dest.split("/")[0])
      )
        sessionStorage.setItem("return", dest);
      else if (!["Login", "Register"].includes(dest))
        sessionStorage.removeItem("return");
      selectShop(undefined);
      if (/^Invite\/(Pool|Group)\/[A-F0-9]{10,16}$/i.test(dest)) {
        sessionStorage.setItem("return", dest);
        routeTo(
          (dest.split("/")[1] === "Pool" ? "Campus Pool" : "Group cart") +
            "/" +
            dest.split("/")[2],
        );
      } else routeTo(dest || "Home");
      window.scrollTo(0, 0);
    }
    routeChange();
    window.addEventListener("hashchange", routeChange);
    function poll() {
      refresh().catch(() => tell("Connection lost. Retrying…"));
    }
    poll();
    const id = setInterval(poll, 4500);
    return () => {
      clearInterval(id);
      window.removeEventListener("hashchange", routeChange);
    };
    // refresh is scoped to the selected campus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campus]);
  function go(to: string) {
    navigate(to);
    query("");
    filter({});
  }
  async function run(path: string, b: RecordData = {}, next?: string) {
    const authenticating = path.startsWith("auth/");
    if (loading || (authenticating && authPending.current)) return;
    if (authenticating) authPending.current = true;
    busy(true);
    try {
      if (
        path === "student/join" &&
        b.item &&
        state?.pools.some((p) => p.id === b.id && p.inside)
      ) {
        path = "student/change";
        b = { ...b, value: 1 };
      }
      const x = await api(path, b);
      await refresh();
      if (x.role)
        go(
          x.role === "student"
            ? path === "auth/register" &&
              !sessionStorage.getItem("return")?.startsWith("Invite/")
              ? "Home"
              : sessionStorage.getItem("return") || "Home"
            : x.role,
        );
      else if (x.status === "Ordered") go("Orders");
      else if (next) go(next === "Room" ? "Room/" + x.id : next);
      else if (path !== "recommend") tell("Saved");
      if (x.role) sessionStorage.removeItem("return");
      return x;
    } catch (e) {
      tell((e as Error).message);
    } finally {
      if (authenticating) authPending.current = false;
      busy(false);
    }
  }
  if (!state)
    return (
      <main>
        <div className="skeleton animate-pulse" />
        <div role="status">{msg || "Loading campus…"}</div>
      </main>
    );
  const d = state,
    u = d.me,
    cfg = d.settings,
    student = u?.role === "student",
    college = d.colleges.find((x) => x.id === (u?.campus || campus)),
    shops = d.shops,
    shop = (id: number) => shops.find((x) => x.id === id)!,
    item = (id: number) => d.items.find((x) => x.id === id),
    point = (id: number) => d.points.find((x) => x.id === id),
    pools = d.pools.filter((x) => x.kind === "Pool"),
    mine = d.pools.filter((x) => x.inside);
  const [requested, key] = route.split("/"),
    id = Number(key);
  const invite = key && /^(?:[0-9a-f]{10}|[0-9a-f]{16})$/i.test(key) ? key : "";
  const chosen = shop(selectedShop || id) || shops.find((x) => x.available);
  async function share(p: Pool, native = false) {
    const url =
      location.origin + location.pathname + "#Invite/" + p.kind + "/" + p.code;
    try {
      if (native && navigator.share) {
        await navigator.share({ title: "Join my campus order", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      tell("Invitation link copied");
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        window.prompt("Copy invitation link", url);
    }
  }
  const page0 =
    [
      "Home",
      "Restaurants",
      "Menu",
      "Dish",
      "Campus Pool",
      "Deals",
      "Login",
      "Register",
      "Campus",
      "More",
      "Survey",
      "Simulator",
    ].includes(requested) || u
      ? requested
      : "Login";
  const page =
    !student &&
    [
      "Room",
      "Orders",
      "Group cart",
      "Budget",
      "Rewards",
      "Meal passes",
      "Dining",
      "Create",
      "Campus AI",
    ].includes(requested)
      ? "Login"
      : page0;
  const open = (to: string) => {
    if (!student) {
      sessionStorage.setItem("return", to);
      go("Login");
    } else go(to);
  };
  const nav = (to: string, icon?: React.ReactNode, label = to) => (
    <button
      key={to}
      className={page === to ? "active" : ""}
      onClick={() => go(to)}
    >
      {icon}
      {label}
    </button>
  );
  const menu = (restaurant: number) =>
    d.items.filter((x) => x.restaurant === restaurant && x.available);
  const start = (kind: string, rest: number, dish = 0) =>
    go("Create/" + rest + "/" + kind + "/" + dish);
  function poolCard(p: Pool) {
    const r = shop(p.restaurant),
      n = p.members.length,
      saving = p.estimatedSaving;
    return (
      <button
        key={p.id}
        className="card pool"
        onClick={() => go("Room/" + p.id)}
      >
        <Photo id={r.image} />
        <Timer end={p.deadline} />
        {p.seed === 1 && <span className="demoTag">Demo</span>}
        <div className="pad">
          <div className="spread">
            <h3>{r.name}</h3>
            <span className="rating">
              <Star size={13} fill="currentColor" />
              {r.rating / 10}
            </span>
          </div>
          <small>
            <MapPin size={15} />
            {point(p.point)?.name} · {r.eta} min
          </small>
          <div className="occupancy">
            <div className="spread">
              <span>
                <Users size={15} /> {n}/{p.capacity} joined
              </span>
              <span>
                {p.capacity - n === 1
                  ? "1 spot left"
                  : p.capacity - n + " spots left"}
              </span>
            </div>
            <div className="meter">
              {Array.from({ length: p.capacity }, (_, i) => (
                <i key={i} className={i < n ? "filled" : ""} />
              ))}
            </div>
          </div>
          <div className="spread foot">
            <strong>
              <TicketPercent size={18} />
              Save {money(saving)}
            </strong>
            <span className="orange">
              {p.inside ? "View cart" : n >= p.capacity ? "Full" : "Join pool"}{" "}
              <ArrowRight size={16} />
            </span>
          </div>
        </div>
      </button>
    );
  }
  function dishCard(x: Dish, p?: Pool) {
    const r = shop(x.restaurant),
      m = p?.members.find((a) => a.student === u?.id),
      qty = m?.lines.find((a) => a.item === x.id)?.qty || 0;
    const edit = (value: number) =>
      run("student/change", { id: p?.id, item: x.id, value });
    return (
      <article className="card" key={x.id}>
        <button
          aria-label={"View " + x.name}
          className="block w-full"
          onClick={() => go("Dish/" + x.id)}
        >
          <Photo id={x.image} />
        </button>
        <div className="pad">
          <small>
            {x.veg ? "🟢 Veg" : "🔴 Non-veg"} · {r.name}
          </small>
          <h3>{x.name}</h3>
          <div className="spread">
            <b>
              {money(x.net)} {x.net < x.price && <del>{money(x.price)}</del>}
            </b>
            {!r.available ? (
              "Closed"
            ) : m?.ready ? (
              "Confirmed"
            ) : qty ? (
              <div className="row">
                <button onClick={() => edit(-1)}>−</button>
                {qty}
                <button onClick={() => edit(1)}>+</button>
              </div>
            ) : (
              <button
                className="outline"
                disabled={loading}
                onClick={() =>
                  p
                    ? m
                      ? edit(1)
                      : run("student/join", { id: p.id, item: x.id }, "Room")
                    : go("Dish/" + x.id)
                }
              >
                Add <Plus size={15} />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }
  const list = (xs: React.ReactNode[]) =>
    xs.length ? (
      <div className="cards">{xs}</div>
    ) : (
      <p className="box">
        Nothing here yet. Try another selection or check back later.
      </p>
    );
  const heading = (title: string, target: string) => (
    <div className="spread heading">
      <h2>{title}</h2>
      <button className="orange" onClick={() => go(target)}>
        View all <ArrowRight size={18} />
      </button>
    </div>
  );
  const search = (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        navigate("Restaurants");
      }}
    >
      <Search />
      <input
        aria-label="Search"
        placeholder="Search for food or restaurants"
        value={q}
        onChange={(e) => query(e.target.value)}
      />
    </form>
  );
  const matches = (s: string) =>
    s.toLowerCase().includes(q.trim().toLowerCase());
  const room = d.pools.find((p) => p.id === id),
    self = room?.members.find((m) => m.student === u?.id),
    dish = item(id);
  const locationPicker = (
    <select name="point" aria-label="Pickup point">
      {d.points.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name} · {x.note}
        </option>
      ))}
    </select>
  );
  const colleges = <Picker list={d.colleges} id={u?.campus || campus} />;
  const filtered = d.items.filter((x) => {
    const r = shop(x.restaurant),
      f = filters;
    return (
      x.available &&
      matches(
        [x.name, x.category, x.ingredients, x.tags, r.name, r.cuisine].join(
          " ",
        ),
      ) &&
      (!f.Price || x.net < +f.Price) &&
      (!f.Diet ||
        (f.Diet === "Veg"
          ? x.veg
          : f.Diet === "Non-veg"
            ? !x.veg
            : x.protein)) &&
      (!f.Cuisine || r.cuisine === f.Cuisine) &&
      (!f.Rating || r.rating >= +f.Rating * 10) &&
      (!f.Minutes || r.eta <= +f.Minutes) &&
      (!f.Service ||
        (f.Service === "Pool"
          ? pools.some((p) => p.restaurant === r.id)
          : r.available)) &&
      (!f.Category ||
        (f.Category === "Offers"
          ? x.net < x.price
          : f.Category === "Late night"
            ? r.late
            : f.Category === "Group"
              ? x.name.includes("Combo") && x.net < x.price
              : x.name.includes(f.Category)))
    );
  });
  const links = [
    "Orders",
    "Group cart",
    "Budget",
    "Meal passes",
    "Dining",
    "Rewards",
    "Profile",
    "Survey",
    "Simulator",
  ];
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" onClick={() => go("Home")}>
            <i>
              <GraduationCap size={27} />
            </i>
            <span>
              Swiggy <em>Campus</em>
            </span>
          </button>
          <button className="location" onClick={() => go("Campus")}>
            <MapPin size={18} />
            <span>{college?.name.split(",")[0]}</span>
            <ChevronDown size={15} />
          </button>
          <nav>
            {nav("Home", <House />)}
            {nav("Campus Pool", <Users />)}
            {nav("Deals", <TicketPercent />)}
            {nav("More", <Menu />)}
          </nav>
          <div className="row actions">
            {nav(
              "Group cart",
              <ShoppingBag />,
              "Cart" + (mine.length ? " " + mine.length : ""),
            )}
            <button
              className={u ? "avatar" : "primary"}
              onClick={() => go(u ? "Profile" : "Login")}
            >
              {u ? u.name[0] : "Sign in"}
            </button>
          </div>
        </div>
      </header>
      <main aria-busy={loading}>
        <fieldset disabled={loading} className="min-w-0">
          <motion.div
            key={route}
            initial={{ opacity: 0.92, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            {page === "Home" ? (
              <>
                <section className="hero">
                  <div className="eyebrow">
                    <GraduationCap size={18} /> CAMPUS EXCLUSIVE
                  </div>
                  <h1>
                    Eat smart. Spend less.
                    <br />
                    <span className="together">
                      Together.
                      <svg viewBox="0 0 218 16" aria-hidden="true">
                        <path
                          d="M3 12 Q87 -2 214 7 Q140 5 66 14"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  </h1>
                  <p>
                    Share a delivery with classmates. Split the{" "}
                    {money(cfg.delivery)} fee.
                  </p>
                  <button onClick={() => go("Campus Pool")}>
                    Explore pools <ArrowRight size={18} />
                  </button>
                </section>
                <div className="shortcuts">
                  {search}
                  {nav("Restaurants", <Utensils />)}
                  {nav("Budget", <Wallet />, "My budget")}
                  {nav("Campus AI", <Sparkles />)}
                </div>
                <div className="spread heading liveTitle">
                  <h2>Live campus pools</h2>
                  {pools.length > 0 && (
                    <span className="liveCount">
                      <i />
                      {pools.length} live
                    </span>
                  )}
                  <button className="orange" onClick={() => go("Campus Pool")}>
                    View all <ArrowRight size={18} />
                  </button>
                </div>
                {list(pools.slice(0, 4).map(poolCard))}
                {heading("Student favourites under ₹99", "Deals")}
                {list(
                  shops
                    .slice(4, 8)
                    .flatMap((r) =>
                      menu(r.id)
                        .filter((x) => x.net < 99)
                        .slice(0, 1),
                    )
                    .map((x) => dishCard(x)),
                )}
                {student && <Tools {...{ d, page, run, go, tell }} />}
              </>
            ) : (
              <>
                <div className="spread heading">
                  <h2>
                    {page === "Room"
                      ? (room?.kind || "Closed") + " cart"
                      : page === "Menu"
                        ? shop(id)?.name
                        : page === "Dish"
                          ? dish?.name
                          : page === "Create"
                            ? "Start a " + route.split("/")[2].toLowerCase()
                            : page === "partner"
                              ? "Restaurant workspace"
                              : page === "admin"
                                ? "Campus operations"
                                : page}
                  </h2>
                  {page !== "Home" && nav("Home", <House />)}
                </div>
                {["Login", "Register"].includes(page) ? (
                  <section className="box narrow">
                    <h3>
                      {page === "Login"
                        ? "Welcome to Swiggy Campus"
                        : "Create your student account"}
                    </h3>
                    <form
                      key={page}
                      className="stack authFields"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const b = Object.fromEntries(
                          new FormData(e.currentTarget),
                        );
                        if (page === "Register" && b.confirm !== b.password)
                          return tell("Passwords do not match");
                        run("auth/" + page.toLowerCase(), {
                          ...b,
                          remember: b.remember === "on",
                          id: Number(b.id || 0),
                          value: Number(b.value || 0),
                        });
                      }}
                    >
                      {page === "Register" && (
                        <>
                          <span>College</span>
                          {colleges}
                          <label>
                            Full name
                            <input
                              name="name"
                              autoComplete="name"
                              placeholder="Full name"
                              required
                            />
                          </label>
                          <label>
                            Referral code (optional)
                            <input
                              name="value"
                              type="number"
                              min="1"
                              placeholder="Referral ID (optional)"
                            />
                          </label>
                        </>
                      )}
                      <label>
                        Email address
                        <input
                          type="email"
                          name="email"
                          autoComplete="username"
                          placeholder="Email address"
                          required
                        />
                      </label>
                      <Secret
                        key={page}
                        name="password"
                        label="Password"
                        fresh={page === "Register"}
                      />
                      {page === "Register" ? (
                        <Secret name="confirm" label="Confirm password" fresh />
                      ) : (
                        <label className="remember">
                          <input type="checkbox" name="remember" /> Remember me
                          for 30 days
                        </label>
                      )}
                      <Button disabled={loading}>
                        {loading
                          ? "Please wait…"
                          : page === "Login"
                            ? "Sign in"
                            : "Create account"}
                      </Button>
                    </form>
                    <small>
                      Email ownership and college affiliation are unverified.
                      For password help, contact your local administrator.
                    </small>
                    {page === "Register" &&
                      nav("Campus", undefined, "Request a missing college")}
                    {page === "Login"
                      ? nav("Register", undefined, "Create account")
                      : nav("Login", undefined, "Sign in")}
                  </section>
                ) : page === "Campus" ? (
                  <div className="box">
                    <form
                      className="row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const id = Number(
                          new FormData(e.currentTarget).get("id"),
                        );
                        if (u && id !== u.campus)
                          return tell(
                            "Your account is linked to your selected college",
                          );
                        choose(id);
                        go("Home");
                      }}
                    >
                      {colleges}
                      <button className="primary">Select campus</button>
                    </form>
                    <div className="map">
                      {d.points.map((x) => (
                        <div key={x.id}>
                          <MapPin />
                          {x.name}
                          <small>{x.note}</small>
                        </div>
                      ))}
                    </div>
                    Demo pickup schematic · Not to scale
                    <details>
                      <summary>Request a missing college</summary>
                      <form
                        className="stack"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const f = e.currentTarget;
                          if (
                            await run(
                              "auth/request-college",
                              Object.fromEntries(new FormData(f)),
                            )
                          ) {
                            f.reset();
                            tell("College request submitted");
                          }
                        }}
                      >
                        <input
                          name="name"
                          required
                          placeholder="Institution name"
                        />
                        <input name="city" required placeholder="City" />
                        <input name="state" required placeholder="State" />
                        <button className="primary">Send request</button>
                      </form>
                    </details>
                  </div>
                ) : page === "Profile" && u ? (
                  <div className="box stack">
                    <h3>
                      {u.name} · {u.role}
                    </h3>
                    {u.email} · {college?.name}
                    <small>
                      Email ownership and college affiliation are unverified.
                    </small>
                    {!u.email.endsWith("@campus.demo") && (
                      <ChangePassword run={run} />
                    )}
                    {student && (
                      <>
                        <button
                          onClick={() =>
                            run("student/diet", { value: +!u.veg })
                          }
                        >
                          Vegetarian recommendations · {u.veg ? "On" : "Off"}
                        </button>
                        {nav("Orders")}
                        {nav("Budget")}
                        {nav("Rewards")}
                      </>
                    )}
                    {!student && nav(u.role, undefined, "Open dashboard")}
                    <button
                      className="primary"
                      onClick={() => run("auth/logout", {}, "Home")}
                    >
                      Sign out
                    </button>
                  </div>
                ) : page === "More" ? (
                  <div className="box stack">
                    {["Restaurants", "Campus AI", ...links].map((x) =>
                      nav(x, <ChevronRight />),
                    )}
                  </div>
                ) : page === "Campus Pool" || page === "Group cart" ? (
                  <>
                    <div className="row box">
                      <button
                        className="primary"
                        onClick={() =>
                          open(
                            "Create/" +
                              (shops.find((x) => x.available)?.id || 0) +
                              "/" +
                              (page === "Campus Pool" ? "Pool" : "Group"),
                          )
                        }
                      >
                        <Plus />
                        Create {page === "Campus Pool" ? "pool" : "group"}
                      </button>
                      <form
                        className="row"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const code = String(
                            new FormData(e.currentTarget).get("code"),
                          )
                            .trim()
                            .toUpperCase();
                          if (!student)
                            return open(
                              "Invite/" +
                                (page === "Campus Pool" ? "Pool" : "Group") +
                                "/" +
                                code,
                            );
                          run("student/join", { code }, "Room");
                        }}
                      >
                        <input
                          key={route}
                          placeholder={
                            page === "Campus Pool" ? "Pool code" : "Group code"
                          }
                          name="code"
                          defaultValue={invite}
                          autoComplete="off"
                          maxLength={16}
                          required
                        />
                        <button className="outline">
                          {page === "Campus Pool"
                            ? "Join by code"
                            : "Join group"}
                        </button>
                      </form>
                    </div>
                    {list(
                      (page === "Campus Pool" ? pools : mine).map(poolCard),
                    )}
                  </>
                ) : page === "Create" ? (
                  <form
                    className="stack box narrow"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      run(
                        "student/create",
                        {
                          kind: route.split("/")[2],
                          id: +String(f.get("shop")),
                          capacity: Number(f.get("capacity") || 0),
                          value: +String(f.get("minutes")),
                          point: +String(f.get("point")),
                          slot: Date.parse(String(f.get("slot"))) / 1000 || 0,
                          item: Number(route.split("/")[3] || 0),
                        },
                        "Room",
                      );
                    }}
                  >
                    <label>
                      Restaurant
                      <select
                        name="shop"
                        required
                        value={chosen?.id}
                        onChange={(e) => selectShop(+e.target.value)}
                        title={chosen?.name}
                      >
                        {shops
                          .filter(
                            (r) =>
                              r.available &&
                              (!Number(route.split("/")[3]) || r.id === id),
                          )
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>Pickup point{locationPicker}</label>
                    {chosen &&
                      ["Pool", "Group"].includes(route.split("/")[2]) && (
                        <label>
                          Capacity including you
                          <select
                            name="capacity"
                            key={chosen.id}
                            defaultValue={chosen.capacity}
                          >
                            {Array.from(
                              { length: chosen.capacity - 1 },
                              (_, i) => (
                                <option key={i} value={i + 2}>
                                  {i + 2} students
                                </option>
                              ),
                            )}
                          </select>
                        </label>
                      )}
                    <label>
                      Ordering window in minutes
                      <input
                        name="minutes"
                        type="number"
                        defaultValue="15"
                        min="1"
                        max="120"
                        required
                      />
                    </label>
                    <label>
                      Schedule dispatch (optional)
                      <input name="slot" type="datetime-local" />
                    </label>
                    <button className="primary" disabled={loading}>
                      Create cart
                    </button>
                  </form>
                ) : page === "Room" ? (
                  room ? (
                    <>
                      <div className="box stack">
                        <div className="spread">
                          <h3>
                            {shop(room.restaurant).name} ·{" "}
                            {point(room.point)?.name}
                          </h3>
                          <Timer end={room.deadline} />
                        </div>
                        {room.inside &&
                          ["Pool", "Group"].includes(room.kind) && (
                            <div className="invite row">
                              <b>Invite code · {room.code}</b>
                              <button
                                className="outline"
                                onClick={() => share(room)}
                              >
                                <Copy size={16} />
                                Copy link
                              </button>
                              {typeof navigator !== "undefined" &&
                                typeof navigator.share === "function" && (
                                  <button
                                    className="outline"
                                    onClick={() => share(room, true)}
                                  >
                                    <Share2 size={16} />
                                    Share
                                  </button>
                                )}
                            </div>
                          )}
                        {room.inside &&
                          room.members.map((m) => (
                            <div className="spread" key={m.student}>
                              <span>
                                {m.name} {m.student === u?.id ? "(you)" : ""}{" "}
                                {m.ready ? "✓" : ""}
                                <small>
                                  {m.lines
                                    .map(
                                      (l) =>
                                        l.qty +
                                        " × " +
                                        (item(l.item)?.name || "Unavailable"),
                                    )
                                    .join(", ")}
                                </small>
                              </span>
                              {money(m.food)} food · {money(m.total)} total
                            </div>
                          ))}
                        <b>
                          {room.members.length}/{room.capacity} joined{" "}
                          {room.inside && (
                            <>
                              · Group total {money(sum(room.members, "total"))}
                            </>
                          )}
                        </b>
                        <p>
                          Demo payment · {money(cfg.delivery)} delivery split at
                          close + {money(cfg.platform)} platform per person +{" "}
                          {cfg.tax}% tax. Minimum {money(cfg.minimum)} food.
                          Only confirmed carts are charged.{" "}
                          {d.coupons > 0
                            ? money(d.voucherValue) +
                              " voucher applies at checkout."
                            : ""}
                        </p>
                        {self ? (
                          <>
                            <strong>
                              Your estimated saving {money(self.saved)} · Pay{" "}
                              {money(Math.max(0, self.total - d.voucherValue))}
                            </strong>
                            <div className="row">
                              {!self.ready ? (
                                <button
                                  className="primary"
                                  disabled={loading}
                                  onClick={() => run("student/confirm", { id })}
                                >
                                  Confirm demo payment
                                </button>
                              ) : room.host === u?.id &&
                                room.members.every((m) => m.ready) ? (
                                <button
                                  className="primary"
                                  onClick={() => run("student/finish", { id })}
                                >
                                  Finalize checkout
                                </button>
                              ) : (
                                "Waiting for host or deadline"
                              )}
                              <button
                                onClick={() =>
                                  run("student/leave", { id }, "Group cart")
                                }
                              >
                                Leave cart
                              </button>
                            </div>
                          </>
                        ) : (
                          <button
                            className="primary"
                            onClick={() =>
                              student
                                ? run("student/join", { id }, "Room")
                                : open(route)
                            }
                          >
                            Join pool
                          </button>
                        )}
                      </div>
                      {self &&
                        !self.ready &&
                        self.lines
                          .filter((l) => !item(l.item))
                          .map((l) => (
                            <button
                              className="outline"
                              key={l.item}
                              onClick={() =>
                                run("student/change", {
                                  id,
                                  item: l.item,
                                  value: -1,
                                })
                              }
                            >
                              Remove unavailable dish × {l.qty}
                            </button>
                          ))}
                      {list(
                        menu(room.restaurant).map((x) => dishCard(x, room)),
                      )}
                    </>
                  ) : (
                    <div className="box">
                      This cart has closed. {nav("Orders")}
                    </div>
                  )
                ) : page === "Orders" ? (
                  d.orders.length ? (
                    d.orders.map((o) => (
                      <div className="box stack" key={o.id}>
                        <h3>
                          #{o.order} · {shop(o.restaurant).name} ·{" "}
                          {money(o.amount)} {o.seed ? "· Sample" : ""}
                        </h3>
                        {date(o.created)} · {o.kind} · Demo payment · Saved{" "}
                        {money(o.saved)}
                        <p>
                          {o.lines
                            .map((l: RecordData) => l.qty + " × " + l.name)
                            .join(", ")}
                        </p>
                        <div className="row">
                          {["Rejected", "Cancelled"].includes(o.status)
                            ? o.status + " · refunded"
                            : [
                                "Placed",
                                "Preparing",
                                "On the way",
                                "Ready",
                                "Collected",
                              ].map((x, i, a) => (
                                <span
                                  key={x}
                                  className={
                                    i <=
                                    a.indexOf(
                                      o.collected ? "Collected" : o.status,
                                    )
                                      ? "done"
                                      : "muted"
                                  }
                                >
                                  {i <=
                                    a.indexOf(
                                      o.collected ? "Collected" : o.status,
                                    ) && "✓ "}
                                  {x}
                                </span>
                              ))}
                        </div>
                        {o.point.name} · {o.point.note} · Demo pickup ETA{" "}
                        {date(o.start + 30)}
                        {!o.collected &&
                          !["Rejected", "Cancelled"].includes(o.status) && (
                            <>
                              {o.kind === "Solo" && o.status === "Placed" && (
                                <button
                                  className="outline"
                                  onClick={() =>
                                    run("student/cancel", { id: o.id })
                                  }
                                >
                                  Cancel order
                                </button>
                              )}
                              <b>Pickup code {o.pin}</b>
                              {o.status === "Ready" && (
                                <form
                                  className="row"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    run("student/collect", {
                                      id: o.id,
                                      code: new FormData(e.currentTarget).get(
                                        "code",
                                      ),
                                    });
                                  }}
                                >
                                  <input
                                    name="code"
                                    required
                                    placeholder="Enter pickup code"
                                  />
                                  <button className="primary">
                                    <Check />
                                    Collect order
                                  </button>
                                </form>
                              )}
                            </>
                          )}
                      </div>
                    ))
                  ) : (
                    list([])
                  )
                ) : page === "Dish" && dish ? (
                  <section className="box narrow stack">
                    <Photo id={dish.image} />
                    <small>
                      {dish.description} · {dish.category} · ~{dish.prep} min
                      prep
                    </small>
                    <h3>
                      {shop(dish.restaurant).name} · {money(dish.net)} ·{" "}
                      {dish.veg ? "Veg" : "Non-veg"}
                    </h3>
                    {pools
                      .filter((p) => p.restaurant === dish.restaurant)
                      .map((p) => (
                        <button
                          key={p.id}
                          className="primary"
                          onClick={() =>
                            student
                              ? run(
                                  "student/join",
                                  { id: p.id, item: id },
                                  "Room",
                                )
                              : open(route)
                          }
                        >
                          Add to pool · {point(p.point)?.name}
                        </button>
                      ))}
                    {!shop(dish.restaurant).available && (
                      <p>Restaurant closed</p>
                    )}
                    {!!shop(dish.restaurant).available &&
                      ["Solo", "Pool", "Group"].map((k) => (
                        <button
                          className="outline"
                          key={k}
                          onClick={() =>
                            student
                              ? start(k, dish.restaurant, id)
                              : open(route)
                          }
                        >
                          Start {k.toLowerCase()} cart
                        </button>
                      ))}
                  </section>
                ) : page === "Menu" ? (
                  list(menu(id).map((x) => dishCard(x)))
                ) : ["Restaurants", "Deals"].includes(page) ? (
                  <>
                    {search}
                    <div className="row filters">
                      {Object.entries({
                        Price: ["49", "99", "149"],
                        Diet: ["Veg", "Non-veg", "High protein"],
                        Cuisine: [...new Set(shops.map((r) => r.cuisine))],
                        Rating: ["4.4", "4.5"],
                        Minutes: ["15", "20", "30"],
                        Service: ["Open", "Pool"],
                        Category: [
                          "Offers",
                          "Thali",
                          "Combo",
                          "Group",
                          "Late night",
                        ],
                      }).map(([k, a]) => (
                        <select
                          aria-label={k}
                          key={k}
                          value={filters[k] || ""}
                          onChange={(e) =>
                            filter({ ...filters, [k]: e.target.value })
                          }
                        >
                          <option value="">{k}</option>
                          {a.map((x) => (
                            <option key={x} value={x}>
                              {k === "Price" ? "Under ₹" : ""}
                              {x}
                            </option>
                          ))}
                        </select>
                      ))}
                    </div>
                    {page === "Restaurants" &&
                      !Object.values(filters).some(Boolean) &&
                      list(
                        shops
                          .filter(
                            (r) =>
                              matches(r.name + " " + r.cuisine) ||
                              menu(r.id).some((x) =>
                                matches(
                                  [
                                    x.name,
                                    x.category,
                                    x.ingredients,
                                    x.tags,
                                  ].join(" "),
                                ),
                              ),
                          )
                          .map((r) => (
                            <button
                              key={r.id}
                              className="card"
                              onClick={() => go("Menu/" + r.id)}
                            >
                              <Photo id={r.image} />
                              <div className="pad">
                                <h3>{r.name}</h3>
                                {r.cuisine} · ★ {r.rating / 10} ·{" "}
                                {r.available ? r.eta + " min" : "Closed"}
                              </div>
                            </button>
                          )),
                      )}
                    {list(filtered.map((x) => dishCard(x)))}
                  </>
                ) : (
                  <Tools {...{ d, page, run, go, tell }} />
                )}
              </>
            )}
          </motion.div>
        </fieldset>
      </main>
      <footer>
        Unofficial hackathon concept — not affiliated with Swiggy.
        <br />
        Fictional restaurant coverage · Simulated prices, fees, deliveries and
        payments · {nav("Survey")}
      </footer>
      {msg && <aside role="status">{msg}</aside>}
    </>
  );
}
