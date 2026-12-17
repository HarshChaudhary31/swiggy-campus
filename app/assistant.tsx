import { useState, useRef, useEffect } from "react";
import { Mic, Square, AudioLines } from "lucide-react";
import { api, money, type RecordData } from "./types";
import type { Props } from "./tools";

function answer(x: RecordData) {
  const hi = x.hindi,
    total = x.cap == null ? "" : money(x.cap);
  const unit =
    x.people > 1 || x.days > 1
      ? hi
        ? " प्रति व्यक्ति प्रति दिन"
        : " per person per day"
      : "";
  if (x.reason) {
    const reason = hi
      ? (
          {
            fees: "खाने की कीमत बजट में है, लेकिन शुल्क जोड़ने पर कुल खर्च ज़्यादा है।",
            budget: "इस बजट में पूरा ऑर्डर नहीं मिल रहा है।",
            unavailable: "इस समय इन शर्तों के साथ यह खाना उपलब्ध नहीं है।",
          } as RecordData
        )[x.reason]
      : (
          {
            fees: "The food alone fits, but the total with delivery and fees is too high.",
            budget: "No matching meal fits this total, including fees.",
            unavailable: "No matching meal is available with these filters.",
          } as RecordData
        )[x.reason];
    return (
      (total ? total + unit + " · " : "") +
      reason +
      (x.cards.length
        ? hi
          ? " ये दूसरे विकल्प हैं।"
          : " Here are alternatives."
        : "")
    );
  }
  return hi
    ? total
      ? total + unit + " तक के विकल्प, सभी शुल्क सहित।"
      : "आपके लिए ये विकल्प मिले।"
    : total
      ? "Meals up to " + total + unit + ", including fees."
      : "Here are your matches, including fees.";
}
export default function Assistant({ d, go, run, tell }: Props) {
  const [q, set] = useState(""),
    [history, chat] = useState<RecordData[]>([]),
    [status, stage] = useState(""),
    [lang, language] = useState("en-IN"),
    [audio, read] = useState(false),
    [pending, confirm] = useState<RecordData>(),
    [point, pick] = useState(d.points[0]?.id);
  const mic = useRef<RecordData | null>(null),
    busy = useRef(false),
    timer = useRef(0),
    epoch = useRef(0);
  function stop() {
    clearTimeout(timer.current);
    const active = mic.current;
    mic.current = null;
    if (active) {
      active.onend = active.onerror = active.onresult = null;
      active.abort();
    }
    window.speechSynthesis?.cancel();
    stage("");
  }
  useEffect(
    () => () => {
      epoch.current++;
      stop();
    },
    [],
  );
  const signature = JSON.stringify([
    d.items.map((x) => [x.id, x.name, x.net, x.veg, x.protein]),
    d.shops.map((x) => [x.name, x.available, x.capacity]),
    d.pools
      .filter((x) => x.kind === "Pool")
      .map((x) => [x.id, x.members.length, x.inside]),
    d.settings,
    d.spend.remaining,
    d.spend.daily,
    d.budget,
    d.me?.veg,
  ]);
  const current = history.at(-1);
  useEffect(() => {
    if (!current || current.signature === signature) return;
    let stale = false;
    api("recommend", current.request)
      .then((x) => {
        if (!stale) {
          chat((prev) =>
            prev.map((y) => (y === current ? { ...y, ...x, signature } : y)),
          );
          confirm(undefined);
        }
      })
      .catch((e) => {
        if (!stale) tell(e.message);
      });
    return () => {
      stale = true;
    };
  }, [current, signature, tell]);
  async function ask(name: string, spoken = false) {
    name = name.trim();
    if (!name || busy.current) return;
    stop();
    confirm(undefined);
    if (/(?:\badd\b|cart|कार्ट|जोड़)/i.test(name)) {
      if (!current || current.signature !== signature || current.alternative)
        return tell("Search for a matching dish first.");
      const cards = current.cards as RecordData[];
      const index = /second|2nd|दूसर/i.test(name)
        ? 1
        : /third|3rd|तीसर/i.test(name)
          ? 2
          : 0;
      const selected = /cheap|सस्त/i.test(name)
        ? [...cards].sort((a, b) => a.solo - b.solo)[0]
        : cards[index];
      if (!selected) return tell("That result is unavailable.");
      confirm(selected);
      set("");
      return;
    }
    busy.current = true;
    stage("Processing…");
    const token = epoch.current;
    try {
      const request = { name, answers: history.slice(-12).map((h) => h.name) };
      const x = await api("recommend", request);
      if (token !== epoch.current) return;
      chat((h) => [...h, { ...x, name, request, signature }]);
      if (!spoken) set((value) => (value.trim() === name ? "" : value));
      stage("");
      if (audio && window.speechSynthesis) {
        const c = x.cards[0],
          speech = new SpeechSynthesisUtterance(
            answer(x) +
              (c
                ? " " +
                  c.name +
                  ", " +
                  c.restaurant +
                  ", " +
                  c.pooled +
                  (x.hindi ? " रुपये" : " rupees") +
                  (c.pool ? (x.hindi ? " पूल के साथ" : " with a pool") : "")
                : ""),
          );
        speech.lang = x.hindi ? "hi-IN" : "en-IN";
        speech.onend = speech.onerror = () => {
          if (!mic.current && !busy.current) stage("");
        };
        stage("Speaking…");
        window.speechSynthesis.speak(speech);
      }
    } catch (e) {
      tell((e as Error).message);
      stage("");
    } finally {
      busy.current = false;
    }
  }
  function voice() {
    stop();
    const w = window as unknown as RecordData;
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition)
      return tell(
        "Speech recognition unavailable. Type your question instead.",
      );
    try {
      const m = new Recognition();
      mic.current = m;
      m.lang = lang;
      m.continuous = false;
      m.interimResults = false;
      const fail = (message: string) => {
        if (mic.current === m) {
          stop();
          tell(message + " Type your question or retry.");
        }
      };
      m.onerror = (e: RecordData) =>
        fail(
          e.error === "not-allowed" || e.error === "service-not-allowed"
            ? "Microphone permission denied."
            : e.error === "network"
              ? "Speech service is offline. Check your connection."
              : e.error === "audio-capture"
                ? "No microphone found."
                : "Speech unavailable or unclear.",
        );
      m.onend = () => fail("No speech detected.");
      m.onresult = (event: RecordData) => {
        if (mic.current !== m) return;
        const result = event.results[event.resultIndex || 0];
        if (result?.isFinal === false) return;
        const text = result?.[0]?.transcript?.trim();
        if (!text) return fail("No speech detected.");
        stop();
        set(text);
        void ask(text, true);
      };
      stage("Listening…");
      timer.current = window.setTimeout(
        () => fail("Listening timed out."),
        15000,
      );
      m.start();
    } catch {
      stop();
      tell("Cannot start microphone. Type your question instead.");
    }
  }
  function add(c: RecordData) {
    if (!point) return tell("Choose a pickup point");
    run(
      "student/create",
      { kind: "Solo", id: c.restaurantId, item: c.id, point },
      "Room",
    );
  }
  return (
    <>
      <div className="box stack ai">
        <h3>What would you like to eat?</h3>
        <small>
          English, Hindi or Hinglish · Includes simulated fees and tax. Pool
          estimates depend on everyone confirming.
        </small>
        <div className="row">
          {[
            "Lunch under ₹150",
            "High protein under ₹150",
            "₹800 for seven days",
            "मुझे 100 रुपये के अंदर खाना चाहिए",
          ].map((t) => (
            <button key={t} className="outline" onClick={() => ask(t)}>
              {t}
            </button>
          ))}
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <input
            className="flex-1"
            required
            maxLength={100}
            placeholder="Ask Campus AI"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <button
            type="button"
            className={status.startsWith("Listening") ? "pulse" : "outline"}
            disabled={status.startsWith("Processing")}
            onClick={status ? stop : voice}
          >
            {status ? <Square /> : <Mic />}
            {status.startsWith("Listening")
              ? "Stop listening"
              : status.startsWith("Speaking")
                ? "Stop speaking"
                : "Voice"}
          </button>
          <button
            className="primary"
            disabled={status.startsWith("Processing")}
          >
            Ask
          </button>
        </form>
        <div className="row">
          <select
            aria-label="Voice language"
            value={lang}
            onChange={(e) => language(e.target.value)}
          >
            <option value="en-IN">English</option>
            <option value="hi-IN">हिन्दी</option>
          </select>
          <button
            aria-pressed={audio}
            onClick={() => {
              if (!window.speechSynthesis)
                return tell("Speech playback unavailable");
              if (audio) stop();
              read(!audio);
            }}
          >
            <AudioLines /> Read aloud · {audio ? "On" : "Off"}
          </button>
          <select
            aria-label="Cart pickup"
            value={point}
            onChange={(e) => pick(+e.target.value)}
          >
            {d.points.map((p) => (
              <option key={p.id} value={p.id}>
                Pickup · {p.name}
              </option>
            ))}
          </select>
          <strong aria-live="polite">{status}</strong>
          {!!current && (
            <button
              onClick={() => {
                stop();
                epoch.current++;
                chat([]);
                set("");
                confirm(undefined);
              }}
            >
              New conversation
            </button>
          )}
        </div>
        {pending && current?.signature === signature && (
          <div className="row">
            <strong>
              {pending.name} · Solo {money(pending.solo)}
            </strong>
            <button className="primary" onClick={() => add(pending)}>
              Confirm add to cart
            </button>
            <button onClick={() => confirm(undefined)}>Cancel</button>
          </div>
        )}
      </div>
      {[...history].reverse().map((x, i) => (
        <section key={history.length - i}>
          <h3>{x.name}</h3>
          <p className="answer" aria-live="polite">
            {answer(x)}
          </p>
          {x.warning && (
            <p role="note">
              {x.hindi
                ? "खाते की शेष सीमा " +
                  money(x.accountCap) +
                  " है। ऑर्डर से पहले बजट जाँचें।"
                : "Your account has " +
                  money(x.accountCap) +
                  " left within its limits. Check your budget before ordering."}{" "}
              <button onClick={() => go("Budget")}>
                {x.hindi ? "बजट देखें" : "Review budget"}
              </button>
            </p>
          )}
          {i > 0 ? (
            <small>{x.cards.map((c: RecordData) => c.name).join(" · ")}</small>
          ) : x.signature !== signature ? (
            <p>Updating menu…</p>
          ) : (
            <>
              {x.reason === "fees" && (
                <button onClick={() => go("Campus Pool")}>
                  {x.hindi
                    ? "डिलीवरी बाँटने के लिए पूल देखें"
                    : "Explore pools to split delivery"}
                </button>
              )}
              <div className="cards mt-4">
                {x.cards.map((c: RecordData) => {
                  const dish = d.items.find((y) => y.id === c.id),
                    r = d.shops.find((y) => y.id === c.restaurantId);
                  if (
                    !dish?.available ||
                    !r?.available ||
                    dish.net !== c.price ||
                    dish.name !== c.name ||
                    r.name !== c.restaurant
                  )
                    return null;
                  return (
                    <article className="card" key={c.id}>
                      <div
                        className="photo"
                        style={{
                          backgroundImage: "url(/" + dish.image + ".webp)",
                        }}
                      />
                      <div className="pad stack">
                        <small>
                          {r.name} · ★ {r.rating / 10} · {r.eta} min
                        </small>
                        <h3>{dish.name}</h3>
                        <b>
                          {dish.veg ? "Veg" : "Non-veg"} · Item {money(c.price)}
                        </b>
                        <small>
                          Platform {money(c.platform)} · Tax {money(c.tax)}
                          <br />
                          Solo delivery {money(c.delivery)} · Total{" "}
                          {money(c.solo)}{" "}
                          {x.cap != null &&
                            c.solo > x.cap &&
                            (x.hindi
                              ? "· सिर्फ़ पूल बजट में है"
                              : "· Only the pool fits your budget")}
                        </small>
                        <button className="outline" onClick={() => add(c)}>
                          {x.hindi ? "कार्ट में डालें" : "Add to cart"}
                        </button>
                        {!!c.pool && (
                          <>
                            <small>
                              {c.point} · Pool delivery{" "}
                              {money(c.delivery - c.saved)}
                            </small>
                            <strong>
                              Pool {money(c.pooled)} · Save {money(c.saved)}
                            </strong>
                            <button
                              className="primary"
                              onClick={() =>
                                run(
                                  "student/join",
                                  { id: c.pool, item: c.id },
                                  "Room",
                                )
                              }
                            >
                              {x.hindi ? "पूल में जुड़ें" : "Join Campus Pool"}
                            </button>
                          </>
                        )}
                        <button onClick={() => go("Menu/" + r.id)}>
                          {x.hindi ? "रेस्टोरेंट देखें" : "View restaurant"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      ))}
    </>
  );
}
