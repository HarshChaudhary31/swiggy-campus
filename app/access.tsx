import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { RecordData } from "./types";
import type { Props } from "./tools";
export function Picker({ list, id }: { list: RecordData[]; id: number }) {
  const [selected, choose] = useState(id);
  const [term, search] = useState(""),
    [state, region] = useState(""),
    [city, place] = useState("");
  const regional = list.filter(
      (c) => c.active && (!state || c.state === state),
    ),
    options = regional.filter(
      (c) =>
        (!city || city === c.city) &&
        [c.name, c.title, c.city, c.state, c.domain]
          .join(" ")
          .toLowerCase()
          .includes(term.trim().toLowerCase()),
    );
  return (
    <div className="stack picker">
      <input
        type="search"
        aria-label="Search colleges"
        placeholder="Search colleges or cities"
        value={term}
        onChange={(e) => search(e.target.value)}
      />
      <div className="row">
        {["state", "city"].map((k) => (
          <select
            key={k}
            aria-label={"Filter by " + k}
            value={k === "state" ? state : city}
            onChange={(e) => {
              if (k === "state") {
                region(e.target.value);
                place("");
              } else place(e.target.value);
            }}
          >
            <option value="">All {k === "state" ? "states" : "cities"}</option>
            {[
              ...new Set(
                (k === "state" ? list : regional)
                  .map((c) => c[k])
                  .filter(Boolean),
              ),
            ]
              .sort()
              .map((v) => (
                <option key={v}>{v}</option>
              ))}
          </select>
        ))}
      </div>
      <select
        required
        key={term + state + city}
        name="id"
        aria-label="College"
        title={(options.find((c) => c.id === selected) || options[0])?.title}
        value={
          options.some((c) => c.id === selected)
            ? selected
            : (options[0]?.id ?? "")
        }
        onChange={(e) => choose(+e.target.value)}
      >
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.title} · {c.city}, {c.state}
          </option>
        ))}
      </select>
      {!options.length && (
        <strong>No matching college. Request one on the Campus page.</strong>
      )}
      <small>
        Use any personal or institutional email. Pickup points and coverage are
        simulated. No official partnerships.
      </small>
    </div>
  );
}
export function Secret({
  name,
  label,
  fresh = false,
}: {
  name: string;
  label: string;
  fresh?: boolean;
}) {
  const [visible, show] = useState(false),
    [value, set] = useState("");
  const score = [
    value.length >= 8,
    value.length >= 12,
    /[A-Z]/.test(value) && /[a-z]/.test(value),
    /\d/.test(value),
    /[^\w]/.test(value),
  ].filter(Boolean).length;
  return (
    <div>
      <label htmlFor={"secret-" + name}>{label}</label>
      <div className="secret">
        <input
          required
          id={"secret-" + name}
          name={name}
          aria-label={label}
          value={value}
          onChange={(e) => set(e.target.value)}
          type={visible ? "text" : "password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          placeholder={label + (fresh ? " · 8+ characters" : "")}
          minLength={fresh ? 8 : 1}
          maxLength={128}
        />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {fresh && name !== "confirm" && value && (
        <small>
          Strength <meter min={0} max={5} value={score} />{" "}
          {value.length < 8 || score < 3
            ? "Weak"
            : score < 4
              ? "Fair"
              : "Strong"}
        </small>
      )}
    </div>
  );
}
export function ChangePassword({ run }: { run: Props["run"] }) {
  const [open, set] = useState(false);
  return open ? (
    <form
      className="stack box"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          "auth/change",
          Object.fromEntries(new FormData(e.currentTarget)),
          "Login",
        );
      }}
    >
      <Secret name="password" label="Current password" />
      <Secret fresh name="new_password" label="New password" />
      <Secret fresh name="confirm" label="Confirm password" />
      <button className="primary">Save new password</button>
      <button type="button" onClick={() => set(false)}>
        Cancel
      </button>
    </form>
  ) : (
    <button onClick={() => set(true)}>Change password</button>
  );
}
