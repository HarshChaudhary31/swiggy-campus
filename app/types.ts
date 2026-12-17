export type RecordData = Record<string, any>;
export type Line = { item: number; qty: number; price: number; name?: string };
export type Member = {
  student: number;
  name: string;
  food: number;
  total: number;
  saved: number;
  ready: number;
  lines: Line[];
};
export type Pool = {
  capacity: number;
  estimatedSaving: number;
  id: number;
  restaurant: number;
  point: number;
  kind: string;
  host: number;
  inside: boolean;
  deadline: number;
  code: string;
  members: Member[];
  seed: number;
};
export type Dish = {
  image: number;
  category: string;
  tags: string;
  ingredients: string;
  description: string;
  prep: number;
  id: number;
  restaurant: number;
  name: string;
  price: number;
  net: number;
  available: number;
  veg: number;
  protein: number;
};
export type Shop = {
  late: boolean;
  image: number;
  id: number;
  name: string;
  capacity: number;
  eta: number;
  rating: number;
  cuisine: string;
  available: number;
  owner: number;
};
export type State = {
  requests: RecordData[];
  coupons: number;
  voucherValue: number;
  spend: RecordData;
  uses: RecordData[];
  me: RecordData | null;
  demo: boolean;
  resetEnabled: boolean;
  serverTime: number;
  shops: Shop[];
  items: Dish[];
  pools: Pool[];
  orders: RecordData[];
  points: RecordData[];
  colleges: RecordData[];
  settings: RecordData;
  budget: RecordData;
  passes: RecordData[];
  rewards: RecordData[];
  bookings: RecordData[];
  students: RecordData[];
  subscriptions: RecordData[];
  surveys: RecordData[];
  leaders: RecordData[];
};
export const sum = (arr: RecordData[], k: string) =>
  arr.reduce((n, x) => n + x[k], 0);
export const money = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
export const date = (n: number) =>
  new Date(n * 1000).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
export async function api(path: string, body?: RecordData) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const x = await r.json().catch(() => {
    throw Error("Service unavailable. Please retry.");
  });
  if (!r.ok)
    throw Error(typeof x.detail === "string" ? x.detail : "Check your input");
  return x;
}
