import Assistant from "./assistant";
import { useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { State, RecordData, money, date, sum, api } from "./types";
import Portals from "./portals";
export type Props = {
  d: State;
  page: string;
  go: (s: string) => void;
  tell: (s: string) => void;
  run: (path: string, b?: RecordData, next?: string) => Promise<any>;
};
export function Stats({ values }: { values: RecordData }) {
  return (
    <div className="stats">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <h3>{v}</h3>
        </div>
      ))}
    </div>
  );
}
export function Chart({ rows }: { rows: RecordData[] }) {
  return (
    <div className="box">
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={rows}>
          <CartesianGrid vertical={false} stroke="#eee" />
          <XAxis dataKey="name" fontSize={11} />
          <YAxis width={45} fontSize={12} />
          <Tooltip />
          <Bar dataKey="value" fill="#fc8019" radius={[7, 7, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
const questions = [
  "Monthly food spend (₹)",
  "How often do you order?",
  "Biggest ordering problem",
  "Do delivery fees discourage orders?",
  "Would you join a shared delivery?",
  "Preferred meal price",
  "Would you buy a meal pass?",
  "Preferred pickup point",
  "How often do you skip meals due to cost?",
  "Feedback (optional)",
];
const yes = ["Yes", "No", "Maybe"];
const fields = [
  [],
  ["Daily", "Weekly", "Monthly", "Rarely"],
  [
    "Delivery fees",
    "Prices",
    "Late delivery",
    "Limited choices",
    "Pickup access",
  ],
  yes,
  yes,
  ["Below ₹49", "₹49–74", "₹75–99", "₹100–149", "₹150+"],
  yes,
  [],
  ["Never", "Rarely", "Weekly", "Daily"],
  [],
];
function Survey({ d, run, tell }: Props) {
  const [done, set] = useState(false);
  return (
    <div className="box narrow">
      <h3>Help shape campus dining</h3>
      <p>
        Anonymous demo research. Responses are visible to demo admins. Please
        omit personal details.
      </p>
      <button
        className="orange"
        onClick={() =>
          (navigator.clipboard?.writeText(location.href) ?? Promise.reject())
            .then(() => tell("Survey link copied"))
            .catch(() => tell(location.href))
        }
      >
        Copy survey link
      </button>
      {done ? (
        <strong>Response recorded. Thank you!</strong>
      ) : (
        <form
          className="stack mt-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const answers = Array.from(new FormData(e.currentTarget).values());
            if (await run("survey", { answers })) set(true);
          }}
        >
          {questions.map((q, i) => (
            <label key={q}>
              {q}
              {i === 0 ? (
                <input type="number" min="0" max="1000000" required name="0" />
              ) : i === 9 ? (
                <textarea name="9" maxLength={500} />
              ) : (
                <select required name={String(i)}>
                  <option value="">Choose…</option>
                  {(i === 7 ? d.points.map((x) => x.name) : fields[i]).map(
                    (x) => (
                      <option key={x}>{x}</option>
                    ),
                  )}
                </select>
              )}
            </label>
          ))}
          <button className="primary">Submit survey</button>
        </form>
      )}
    </div>
  );
}
function Research({ d }: Props) {
  const [include, set] = useState(false),
    surveys = d.surveys.filter((x) => include || !x.seed);
  const dist = (i: number) => {
    const counts = new Map<string, number>();
    for (const x of surveys) {
      const k = x.answers[i];
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return Array.from(counts, ([name, value]) => ({ name, value })).sort(
      (a, b) => b.value - a.value,
    );
  };
  function exportFile() {
    const csv = [
      ["Synthetic", ...questions],
      ...surveys.map((x) => [x.seed ? "Yes" : "No", ...x.answers]),
    ]
      .map((a) =>
        a
          .map(
            (x) =>
              '"' +
              String(x)
                .replace(/^[\s]*[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv" }),
    );
    link.download = "campus-research.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }
  return (
    <>
      <div className="row">
        <button className="outline" onClick={() => set(!include)}>
          {include ? "Exclude" : "Include"} synthetic examples
        </button>
        <button onClick={exportFile}>Export CSV</button>
      </div>
      <p>
        {surveys.length} responses ·{" "}
        {include
          ? "Includes synthetic responses"
          : "Submitted only · unverified"}
      </p>
      {surveys.length > 0 && (
        <>
          <Stats
            values={{
              "Mean monthly spend": money(
                sum(
                  surveys.map((x) => ({ n: +x.answers[0] })),
                  "n",
                ) / surveys.length,
              ),
              "Top problem": dist(2)[0].name,
              "Preferred price": dist(5)[0].name,
            }}
          />
          {questions.slice(1, 9).map((x, i) => (
            <div key={x}>
              <h3>{x}</h3>
              <Chart rows={dist(i + 1)} />
            </div>
          ))}
          {surveys.map((x) => (
            <p key={x.id}>
              {x.seed ? "Synthetic · " : ""}
              {x.answers[9]}
            </p>
          ))}
        </>
      )}
    </>
  );
}
const labels = [
  "Campuses",
  "Students per campus",
  "Adoption %",
  "Monthly orders / active student",
  "Average order ₹",
  "Commission %",
  "Pooled orders %",
  "Students per pool",
  "Delivery cost ₹",
  "Platform fee ₹",
  "Discounts & rewards ₹",
  "Processing ₹",
  "Variable ops ₹",
];
function Simulator() {
  const [v, set] = useState([10, 5000, 25, 6, 150, 20, 60, 5, 60, 4, 4, 2, 3]),
    [result, show] = useState<RecordData>({});
  useEffect(() => {
    let active = true;
    const t = setTimeout(
      () =>
        api("simulate", { values: v })
          .then((x) => {
            if (active) show(x);
          })
          .catch(() => {
            if (active) show({ Error: "Check inputs" });
          }),
      150,
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [v]);
  return (
    <>
      <p>
        Hypothetical monthly projections · No official Swiggy data. Cost inputs
        are per order, delivery per trip. Students split an assumed charge equal
        to trip cost. Margin excludes delivery receipts.
      </p>
      <div className="stats">
        {labels.map((x, i) => (
          <label key={x}>
            {x}
            <input
              type="number"
              min={i === 7 ? 1 : 0}
              value={v[i]}
              onChange={(e) =>
                set(v.map((n, j) => (i === j ? +e.target.value : n)))
              }
            />
          </label>
        ))}
      </div>
      <Stats
        values={Object.fromEntries(
          Object.entries(result).map(([k, n]) => [
            k,
            typeof n === "number" ? n.toLocaleString("en-IN") : n,
          ]),
        )}
      />
      <Chart
        rows={["Individual margin", "Pool margin"].map((name) => ({
          name,
          value: result[name],
        }))}
      />
    </>
  );
}
function Budget({ d, page, go, run }: Props) {
  const b = d.spend,
    events: RecordData[] = b.events;
  const [today] = useState(() => new Date()),
    [range, set] = useState(7);
  const day = (n: number) =>
    new Date(n * 1000).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
    });
  const rows = Array.from({ length: range }, (_, i) => {
    const name = day(today.getTime() / 1000 - 86400 * (range - i - 1));
    return {
      name,
      value: sum(
        events.filter((x) => day(x.created) === name),
        "amount",
      ),
    };
  });
  const cap =
    b.remaining == null
      ? Infinity
      : Math.min(d.budget.daily, b.suggested, Math.floor(b.remaining / 7));
  const choices = d.items.filter(
    (x) =>
      x.available &&
      (!d.me?.veg || x.veg) &&
      d.shops.some((r) => r.id === x.restaurant && r.available) &&
      x.net >= d.settings.minimum &&
      x.net +
        Math.round((x.net * d.settings.tax) / 100) +
        d.settings.platform +
        d.settings.delivery <=
        cap,
  );
  return (
    <>
      <h2>{page === "Home" ? d.me?.name + "’s campus" : "This month"}</h2>
      <Stats
        values={{
          Remaining: b.remaining == null ? "Not set" : money(b.remaining),
          "Spent today": money(b.daily),
          "This month": money(b.month),
          "Daily target": b.suggested == null ? "Not set" : money(b.suggested),
          "Delivery savings": money(b.saved),
          Points: sum(d.rewards, "points"),
        }}
      />
      {page === "Home" ? (
        <div className="box row">
          {["Budget", "Orders", "Meal passes", "Rewards", "Group cart"].map(
            (x) => (
              <button className="outline" key={x} onClick={() => go(x)}>
                {x}
              </button>
            ),
          )}
          {sum(
            d.passes.filter((x) => x.expires > d.serverTime),
            "credits",
          )}{" "}
          meal credits ·{" "}
          {
            d.orders.filter(
              (o) =>
                !o.collected && !["Rejected", "Cancelled"].includes(o.status),
            ).length
          }{" "}
          active orders
        </div>
      ) : (
        <>
          <form
            className="box row"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run("student/budget", {
                value: Number(f.get("monthly")),
                id: Number(f.get("daily")),
              });
            }}
          >
            {["monthly", "daily"].map((k) => (
              <label key={k} className="capitalize">
                {k} limit ₹
                <input
                  name={k}
                  type="number"
                  required
                  min="1"
                  defaultValue={d.budget[k] ?? ""}
                />
              </label>
            ))}
            <button className="primary">Save limits</button>
          </form>
          <p>
            {b.days} days remaining ·{" "}
            {b.remaining == null
              ? "Set a budget to track limits"
              : b.remaining <= 0 || b.daily >= d.budget.daily
                ? "Limit reached"
                : b.daily > b.suggested
                  ? "Above today’s target"
                  : "On track"}
          </p>
          <div className="row">
            {[7, 30].map((n) => (
              <button key={n} className="outline" onClick={() => set(n)}>
                Last {n} days
              </button>
            ))}
            {money(sum(rows, "value"))}
          </div>
          <Chart rows={rows} />
          <h3>All-time expenses by category</h3>
          <Chart
            rows={Array.from(new Set(events.map((e) => e.category))).map(
              (name) => ({
                name,
                value: sum(
                  events.filter((x) => x.category === name),
                  "amount",
                ),
              }),
            )}
          />
          <h3>
            Weekly plan · One solo meal a day{" "}
            {Number.isFinite(cap) ? "up to " + money(cap) : ""}
          </h3>
          {choices.length ? (
            Array.from({ length: 7 }, (_, i) => (
              <button
                className="my-3"
                key={i}
                onClick={() => go("Dish/" + choices[i % choices.length].id)}
              >
                Day {i + 1} · {choices[i % choices.length].name}
              </button>
            ))
          ) : (
            <button className="orange" onClick={() => go("Campus AI")}>
              No solo options fit. Check pooled meals
            </button>
          )}
        </>
      )}
      <h3>Recent transactions</h3>
      {d.demo && <small>Demo activity includes sample purchases.</small>}
      {[...events]
        .sort((a, b) => b.created - a.created)
        .slice(0, 6)
        .map((x, i) => (
          <p key={i}>
            {date(x.created)} · {x.category} · {money(x.amount)}
          </p>
        ))}
    </>
  );
}
export default function Tools(props: Props) {
  const { d, page } = props;
  if (page === "Survey") return <Survey {...props} />;
  if (page === "Simulator") return <Simulator />;
  if (page === "Research" && d.me?.role === "admin")
    return <Research {...props} />;
  if (d.me?.role === "student") {
    if (page === "Campus AI") return <Assistant {...props} />;
    if (page === "Home" || page === "Budget") return <Budget {...props} />;
  }
  return <Portals {...props} />;
}
