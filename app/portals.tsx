import { useState } from "react";
import type { Props } from "./tools";
import { Chart, Stats } from "./tools";
import { RecordData, date, sum, money } from "./types";
const slot = (f: FormData) => Date.parse(String(f.get("slot"))) / 1000;
function Benefits({ d, page, run, go }: Props) {
  const [count, set] = useState(5),
    [selectedRestaurant, pick] = useState(0),
    [budget, limit] = useState(1500),
    [occasion, choose] = useState("Birthday"),
    now = d.serverTime;
  const eligible = d.shops.filter(
    (r) =>
      r.available &&
      d.items.some((i) => i.restaurant === r.id && i.available && i.net <= 110),
  );
  const restaurant =
    eligible.find((r) => r.id === selectedRestaurant)?.id ??
    eligible[0]?.id ??
    0;
  const name = (id: number) => d.shops.find((x) => x.id === id)?.name;
  if (page === "Rewards") {
    const points = sum(d.rewards, "points");
    return (
      <>
        <Stats
          values={{
            Points: points,
            "Referral ID": d.me?.id,
            Badge: d.rewards.some((x) => x.reason === "Three pickups")
              ? "Campus regular"
              : d.rewards.some((x) => x.reason.startsWith("Pool"))
                ? "Pool pioneer"
                : "New student",
          }}
        />
        <div className="box stack">
          {d.coupons} vouchers available · One applies automatically per paid
          order. Complete three non-sample pickups for a bonus. Share your ID at
          registration to earn {d.settings.referral} points per verified friend.
          <button className="primary" onClick={() => run("student/reward")}>
            Redeem 50 points for a ₹10 demo voucher
          </button>
          {d.rewards.map((x) => (
            <p key={x.id}>
              {date(x.created)} · {x.reason} · {x.points} pts
            </p>
          ))}
        </div>
        <h3>Campus leaderboard · Current balance</h3>
        <Chart
          rows={d.leaders.map((x) => ({ name: x.name, value: x.points }))}
        />
      </>
    );
  }
  if (page === "Dining")
    return (
      <>
        <div className="box row">
          <label>
            Occasion
            <select value={occasion} onChange={(e) => choose(e.target.value)}>
              {[
                "Birthday",
                "Society event",
                "Hackathon",
                "Group outing",
                "Fest",
                "Farewell",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Guests
            <input
              type="number"
              min={2}
              max={250}
              value={count}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
          <label>
            Group budget ₹
            <input
              type="number"
              value={budget}
              onChange={(e) => limit(+e.target.value)}
            />
          </label>
        </div>
        <p>
          One combo per guest · 10% group discount for six or more · Demo
          booking requests only
        </p>
        {d.items
          .filter(
            (x) =>
              x.name.includes("Combo") &&
              x.available &&
              d.shops.some((y) => y.id === x.restaurant && y.available),
          )
          .map((x) => {
            const cost = Math.floor(
              (x.net * count * (count >= 6 ? 90 : 100)) / 100,
            );
            return cost <= budget && count >= 2 ? (
              <form
                key={x.id}
                className="box row"
                onSubmit={(e) => {
                  e.preventDefault();
                  run("student/book", {
                    id: x.restaurant,
                    item: x.id,
                    name: occasion,
                    value: count,
                    point: budget,
                    slot: slot(new FormData(e.currentTarget)),
                  });
                }}
              >
                <h3>{name(x.restaurant)}</h3>
                {x.name} × {count} · {money(cost)}
                <input name="slot" type="datetime-local" required />
                <button className="outline">Request booking</button>
              </form>
            ) : null;
          })}
        <h3>My requests</h3>
        {d.bookings.map((x) => (
          <p key={x.id}>
            {x.occasion} · {name(x.restaurant)} · {date(x.slot)} ·{" "}
            {money(x.total)}
          </p>
        ))}
      </>
    );
  if (page === "Meal passes")
    return (
      <>
        <p>
          Eligible dishes up to ₹110. Delivery included. One redemption per
          scheduled time per pass.
        </p>
        <div className="box stack">
          <select
            aria-label="Participating restaurant"
            value={restaurant}
            onChange={(e) => pick(+e.target.value)}
          >
            {eligible.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <div className="row">
            {[5, 10, 20].map((n) => (
              <button className="outline" key={n} onClick={() => set(n)}>
                {n} meals · {n <= 10 ? 7 : 30} days ·{" "}
                {money(n * d.settings.credit)}
              </button>
            ))}
          </div>
          <label>
            Custom meal count
            <input
              type="number"
              min={1}
              max={60}
              value={count}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={
              !restaurant || count < 1 || count > 60 || !Number.isInteger(count)
            }
            onClick={() =>
              run("student/purchase", { id: restaurant, value: count })
            }
          >
            {!restaurant ? "No eligible restaurant" : "Demo purchase"} ·{" "}
            {money(count * d.settings.credit)} · {count <= 10 ? 7 : 30} days
          </button>
        </div>
        {d.passes.map((x) => (
          <form
            className="box stack"
            key={x.id}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(
                "student/redeem",
                {
                  id: x.id,
                  item: Number(f.get("item")),
                  point: Number(f.get("point")),
                  slot: slot(f),
                },
                "Orders",
              );
            }}
          >
            <h3>
              {name(x.restaurant)} · {x.credits}/{x.count} credits
            </h3>
            Expires {date(x.expires)} · Regular value redeemed minus full pass
            cost{" "}
            {money(
              sum(
                d.uses.filter((y) => y.subscription === x.id),
                "value",
              ) - x.cost,
            )}
            {x.credits > 0 && x.expires > now && (
              <>
                <select name="item" aria-label="Eligible dish" required>
                  {d.items
                    .filter(
                      (y) =>
                        y.restaurant === x.restaurant &&
                        y.available &&
                        y.net <= 110,
                    )
                    .map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                </select>
                <select name="point" aria-label="Pickup">
                  {d.points.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </select>
                <label>
                  Scheduled dispatch
                  <input type="datetime-local" name="slot" required />
                </label>
                <button className="outline">Redeem and schedule</button>
              </>
            )}
          </form>
        ))}
      </>
    );
  return <button onClick={() => go("Home")}>Back to campus</button>;
}
function Partner({ d, run }: Props) {
  const [edit, set] = useState(0),
    shop = d.shops.find((x) => x.owner === d.me?.id);
  if (!shop) return <p>No linked restaurant.</p>;
  const menu = d.items.filter((x) => x.restaurant === shop.id),
    item = menu.find((x) => x.id === edit),
    paid = d.orders.filter(
      (o) => !["Rejected", "Cancelled"].includes(o.status),
    );
  const orders = Array.from(new Set(d.orders.map((x) => x.order)));
  const update = (path: string, b: RecordData) =>
    run("partner/" + path, { id: shop.id, ...b });
  return (
    <>
      <h3>{shop.name}</h3>
      <Stats
        values={{
          "Booked demo payments": money(sum(paid, "amount")),
          "Consolidated tickets": orders.length,
          "Event guests": sum(d.bookings, "size"),
        }}
      />
      {orders.map((id) => {
        const group = d.orders.filter((o) => o.order === id),
          o = group[0];
        const next: RecordData = {
          Placed: ["Preparing", "Rejected"],
          Preparing: ["On the way", "Rejected"],
          "On the way": ["Ready"],
          Ready: ["Rejected"],
        };
        return (
          <section key={id} className="box stack">
            <h3>
              #{id} · {o.kind} · {o.status} {o.seed ? "· Sample" : ""}
            </h3>
            {o.point.name} · Dispatch {date(o.start)} · {group.length} orders
            {group.map((x) => (
              <p key={x.id}>
                Student {x.student} ·{" "}
                {x.lines
                  .map((l: RecordData) => l.qty + " × " + l.name)
                  .join(", ")}{" "}
                · {money(x.amount)} {x.collected ? "✓ Collected" : ""}
              </p>
            ))}
            <div className="row">
              {!group.some((x) => x.collected) &&
                next[o.status]
                  ?.filter(
                    (name: string) =>
                      name === "Rejected" || o.start <= d.serverTime,
                  )
                  .map((name: string) => (
                    <button
                      className="outline"
                      key={name}
                      onClick={() => update("status", { item: id, name })}
                    >
                      {name === "Preparing" ? "Accept & prepare" : name}
                    </button>
                  ))}
            </div>
          </section>
        );
      })}
      <h3>Event demand</h3>
      {d.bookings.map((x) => (
        <p key={x.id}>
          {x.occasion} · {date(x.slot)} · {x.size} guests · {money(x.total)}
        </p>
      ))}
      <form
        className="box row"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          update("profile", {
            name: f.get("name"),
            item: Number(f.get("eta")),
            value: Number(f.get("capacity")),
            point: +f.has("open"),
            late: f.has("late"),
          });
        }}
      >
        <label>
          Restaurant
          <input required name="name" defaultValue={shop.name} />
        </label>
        <label>
          Capacity
          <input type="number" name="capacity" defaultValue={shop.capacity} />
        </label>
        <label>
          ETA minutes
          <input type="number" name="eta" defaultValue={shop.eta} />
        </label>
        <label>
          Open
          <input
            type="checkbox"
            name="open"
            defaultChecked={!!shop.available}
          />
        </label>
        <label>
          Late night
          <input type="checkbox" name="late" defaultChecked={shop.late} />
        </label>
        <button className="primary">Save profile</button>
      </form>
      <h3>Manage menu</h3>
      <select value={edit} onChange={(e) => set(+e.target.value)}>
        <option value="0">New dish</option>
        {menu.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      <form
        key={edit}
        className="box row"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          update("menu", {
            item: edit,
            name: f.get("name"),
            value: Number(f.get("price")),
            point: Number(f.get("offer")),
            flags: ["available", "veg", "protein"].map((k) => +f.has(k)),
          });
        }}
      >
        <label>
          Name
          <input required name="name" defaultValue={item?.name} />
        </label>
        <label>
          Price ₹
          <input
            type="number"
            name="price"
            required
            defaultValue={item?.price}
          />
        </label>
        <label>
          7-day discount ₹
          <input
            type="number"
            name="offer"
            defaultValue={item ? item.price - item.net : 0}
          />
        </label>
        {(["available", "veg", "protein"] as const).map((k) => (
          <label key={k}>
            {k === "available" ? "Listed on menu" : k}
            <input
              type="checkbox"
              name={k}
              defaultChecked={item ? !!item[k] : k !== "protein"}
            />
          </label>
        ))}
        <button className="primary">Save dish</button>
      </form>
    </>
  );
}
function Admin({ d, go, run }: Props) {
  const [campus, pick] = useState(0),
    [shop, select] = useState(0),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [include, set] = useState(false);
  const within = (x: RecordData) =>
    (!from || x.created >= Date.parse(from + "T00:00:00+05:30") / 1000) &&
    (!to || x.created <= Date.parse(to + "T23:59:59+05:30") / 1000);
  const students = d.students.filter((x) => !campus || x.campus === campus);
  const orders = d.orders.filter(
    (x) =>
      (include || !x.seed) &&
      !["Rejected", "Cancelled"].includes(x.status) &&
      (!shop || shop === x.restaurant) &&
      (!campus || campus === x.point.campus) &&
      within(x),
  );
  const ids = new Set(orders.map((x) => x.student)),
    n = orders.length,
    trips = new Set(orders.map((x) => x.order)).size;
  const gov = sum(orders, "amount"),
    sales = orders.reduce(
      (n, x) =>
        n +
        x.lines.reduce((t: number, l: RecordData) => t + l.price * l.qty, 0),
      0,
    );
  const revenue = sales * 0.2 + sum(orders, "fee"),
    cost = trips * d.settings.delivery;
  const pct = (a: number, b: number) =>
    b ? ((100 * a) / b).toFixed(1) + "%" : "—";
  const subs = d.subscriptions.filter(
    (x) =>
      students.some((y) => y.id === x.student) &&
      (!shop || x.restaurant === shop) &&
      within(x) &&
      (include || !x.seed),
  );
  const fields = [
    "delivery",
    "platform",
    "tax",
    "minimum",
    "completion",
    "sharing",
    "referral",
    "credit",
  ];
  return (
    <>
      <div className="row">
        <button className="primary" onClick={() => go("Simulator")}>
          Business simulator
        </button>
        <button className="outline" onClick={() => go("Research")}>
          Survey research
        </button>
      </div>
      <section className="box row">
        <select aria-label="Campus" onChange={(e) => pick(+e.target.value)}>
          <option value={0}>All campuses</option>
          {d.colleges.map((x) => (
            <option value={x.id} key={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Restaurant"
          onChange={(e) => select(+e.target.value)}
        >
          <option value={0}>All restaurants</option>
          {d.shops.map((x) => (
            <option value={x.id} key={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <label>
          From
          <input type="date" onChange={(e) => start(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" onChange={(e) => end(e.target.value)} />
        </label>
        <button onClick={() => set(!include)}>
          {include ? "Hide" : "Include"} sample orders
        </button>
      </section>
      <p>
        {include ? "Sample + demo activity" : "Demo activity only"} · Includes
        simulated participants in completed pools. Registered base includes
        seeded accounts. One contribution counts as one order. Retention proxy =
        active students ordering on multiple dates.
      </p>
      <Stats
        values={{
          "Registered students": students.length,
          "Active students": ids.size,
          "Total orders": n,
          "Gross order value": money(gov),
          "Pool adoption": pct(
            orders.filter((x) => x.kind === "Pool").length,
            n,
          ),
          "Average order": money(gov / (n || 1)),
          "Orders / student": (n / (students.length || 1)).toFixed(2),
          "Repeat days": pct(
            [...ids].filter(
              (i) =>
                new Set(
                  orders
                    .filter((x) => x.student === i)
                    .map((x) =>
                      new Date(x.created * 1000).toLocaleDateString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      }),
                    ),
                ).size > 1,
            ).length,
            ids.size,
          ),
          "Delivery savings": money(sum(orders, "saved")),
          "Pass adoption": pct(
            new Set(subs.map((x) => x.student)).size,
            students.length,
          ),
          "Estimated revenue": money(revenue),
          "Estimated fulfilment": money(cost),
          "Margin / order": money((revenue - cost) / (n || 1)),
        }}
      />
      <p>
        Assumptions · 20% of food gross + booked platform fees, less{" "}
        {money(d.settings.delivery)} per trip. Excludes pass receipts and other
        expenses. Use simulator for sensitivity.
      </p>
      <h3>Payments by restaurant</h3>
      <Chart
        rows={d.shops
          .filter((x) => !shop || x.id === shop)
          .map((x) => ({
            name: x.name,
            value: sum(
              orders.filter((y) => y.restaurant === x.id),
              "amount",
            ),
          }))}
      />
      <h3>Payments by campus</h3>
      <Chart
        rows={d.colleges
          .filter((x) => !campus || x.id === campus)
          .map((x) => ({
            name: x.name,
            value: sum(
              orders.filter((y) => y.point.campus === x.id),
              "amount",
            ),
          }))}
      />
      <h3>Demo settings · ₹, tax %, points and pass price per credit</h3>
      <form
        className="box"
        onSubmit={(e) => {
          e.preventDefault();
          run("admin/settings", {
            flags: Array.from(new FormData(e.currentTarget).values()).map(
              Number,
            ),
          });
        }}
      >
        <div className="stats">
          {fields.map((k) => (
            <label key={k}>
              {k}
              <input
                type="number"
                min={0}
                name={k}
                defaultValue={d.settings[k]}
                required
              />
            </label>
          ))}
        </div>
        <button className="primary">Save settings</button>
      </form>
      <form
        className="box row"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            "admin/college",
            Object.fromEntries(new FormData(e.currentTarget)),
          );
        }}
      >
        <input name="name" required placeholder="College" />
        <input name="city" placeholder="City" />
        <input name="state" placeholder="State" />
        <input required name="code" placeholder="Email domain · .ac.in" />
        <button>Add campus</button>
      </form>
      {d.requests.map((x) => (
        <p key={x.id}>
          Requested · {x.name}, {x.city}, {x.state}
        </p>
      ))}
      {d.colleges
        .filter((c) => c.id === campus)
        .map((c) => (
          <form
            key={c.id}
            className="box row"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run("admin/college", {
                ...Object.fromEntries(f),
                id: c.id,
                value: +f.has("value"),
              });
            }}
          >
            <input
              name="name"
              aria-label="College name"
              required
              defaultValue={c.title}
            />
            <input
              name="code"
              aria-label="Domain"
              required
              defaultValue={c.domain}
            />
            <input name="city" aria-label="City" defaultValue={c.city} />
            <input name="state" aria-label="State" defaultValue={c.state} />
            <label>
              <input type="checkbox" name="value" defaultChecked={!!c.active} />{" "}
              Active
            </label>
            <button>Update campus</button>
          </form>
        ))}
      {campus ? (
        <form
          className="box row"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run("admin/point", {
              id: campus,
              name: f.get("name"),
              code: f.get("code"),
              point: Number(f.get("point")),
            });
          }}
        >
          <select name="point">
            <option value="0">New point</option>
            {d.points
              .filter((x) => x.campus === campus)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
          <input required name="name" placeholder="Pickup name" />
          <input required name="code" placeholder="Instructions" />
          <button>Save pickup</button>
        </form>
      ) : (
        <p>Select a campus above to manage pickup locations.</p>
      )}
      {d.resetEnabled && (
        <button
          className="outline"
          onClick={() => {
            if (
              prompt(
                "Permanently erase all demo data, including registrations and surveys. Type RESET to continue.",
              ) === "RESET"
            )
              run("admin/reset", { code: "RESET" }, "Login");
          }}
        >
          Reset demo data
        </button>
      )}
    </>
  );
}
export default function Portals(props: Props) {
  const { page, d, go } = props;
  if (page === "partner" && d.me?.role === "partner")
    return <Partner {...props} />;
  if (page === "admin" && d.me?.role === "admin") return <Admin {...props} />;
  if (d.me?.role === "student") return <Benefits {...props} />;
  return <button onClick={() => go("Login")}>Switch account</button>;
}
