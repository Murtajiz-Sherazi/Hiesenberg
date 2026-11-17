"use client";
import { useEffect, useState, type FormEvent } from "react";
import { DemoAccess } from "./DemoAccess";
import { CAPABILITIES, CAPABILITY_LABELS, DEFAULT_LIMITS, type Account } from "@/domain/accounts";
type Directory = {
 security:Array<{id:string;account_id?:string;event:string;result:string;created_at:string}>;
  storage: Array<{ account_id: string; bytes: number }>;
  accounts: Account[];
  usage: Array<{
    account_id: string;
    chat: number;
    research: number;
    estimated_tokens: number;
  }>;
  audit: Array<{
    id: string;
    operation: string;
    target_id: string;
    created_at: string;
  }>;
  period: string;
};
type Confirmation = {
  id: string;
  target?: string;
  operation: string;
  counts?: Record<string, number>;
  expiresAt: string;
  consequences: string;
};
export default function Administration() {
  const [data, setData] = useState<Directory>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState("");
  const [target, setTarget] = useState(""),
    [operation, setOperation] = useState("create"),
    [name, setName] = useState(""),
    [kind, setKind] = useState("USER"),
    [notes, setNotes] = useState("");
  const [chosenKey, setChosenKey] = useState(""),
    [key, setKey] = useState(""),
    [limits, setLimits] = useState({ ...DEFAULT_LIMITS }),
    [permissions, setPermissions] = useState<string[]>([...CAPABILITIES]);
  const [confirmation, setConfirmation] = useState<Confirmation>(),
    [exact, setExact] = useState("");
  async function refresh() {
    const response = await fetch("/api/admin/accounts", { cache: "no-store" });
    if (response.status === 401) {
      location.replace("/login");
      return;
    }
    if (!response.ok) {
      setError(
        response.status === 403
          ? "Administrator access required."
          : "Account service unavailable. Check staging migration and configuration.",
      );
      return;
    }
    setData(await response.json());
  }
  useEffect(() => {
    void refresh();
  }, []);
  function select(account: Account) {
    setTarget(account.id);
    setName(account.display_name);
    setLimits(account.usage_limits);
    setPermissions(account.permissions);
    setNotes(account.notes ?? "");
    setOperation("update");
    setConfirmation(undefined);
    setExact("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const body = confirmation
        ? {
            phase: "execute",
            confirmationId: confirmation.id,
            exactTarget: exact,
            key,
          }
        : {
            phase: "prepare",
            operation,
            target: target || undefined,
            key,
            display_name: name,
            account_type: kind,
            notes,
            chosenKey,
            permissions,
            usage_limits: limits,
          };
      const response = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(
          result.error ?? "Operation refused; nothing was confirmed.",
        );
      if (confirmation) {
        setConfirmation(undefined);
        setExact("");
        await refresh();
      } else setConfirmation(result);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Operation unavailable",
      );
    } finally {
      setKey("");
      setChosenKey("");
      setBusy(false);
    }
  }
  return (
    <main className="admin-center">
      <header>
        <a href="/">← Personal workspace</a>
        <span className="eyebrow">OWNER / ACCESS & OPERATIONS</span>
        <h1>Admin Control Center.</h1>
        <p>
          Manage access and allowances. Personal user content is never shown
          here.
        </p>
      </header>
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
      {data && (
        <>
          <DemoAccess demo={data.accounts.find(a=>a.account_type === "DEMO")} refresh={refresh}/>
          <div className="metric-grid">
            {[
              ["Accounts", data.accounts.length],
              [
                "Active",
                data.accounts.filter((a) => a.status === "active").length,
              ],
              [
                "Suspended",
                data.accounts.filter((a) => a.status === "suspended").length,
              ],
              [
                "Demo",
                data.accounts.find((a) => a.account_type === "DEMO")?.status ??
                  "Not configured",
              ],
              [
                "Monthly AI requests",
                data.usage.reduce((sum, u) => sum + u.chat + u.research, 0),
              ],
            ].map(([label, value]) => (
              <article className="panel metric-card" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          <p>
            Usage period: {data.period} (UTC calendar month). Estimated token
            reservations are conservative budget units, not actual billing.
          </p>
          <label>
            Find an account
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <div className="admin-directory">
            {data.accounts
              .filter((a) =>
                `${a.display_name} ${a.id}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((account) => {
                const usage = data.usage.find(
                  (u) => u.account_id === account.id,
                );
                return (
                  <article className="panel" key={account.id}>
                    <span className="eyebrow">
                      {account.account_type} · {account.status}
                    </span>
                    <h2>{account.display_name}</h2>
                    <code>{account.id}</code>
                    <p>
                      Created{" "}
                      {new Date(account.created_at).toLocaleDateString()} · Last
                      login{" "}
                      {account.last_login_at
                        ? new Date(account.last_login_at).toLocaleString()
                        : "Never"}
                    </p>
                    <p>
                      Chat: {usage?.chat ?? 0}/{account.usage_limits.chat} ·
                      Research: {usage?.research ?? 0}/
                      {account.usage_limits.research}
                      <br />
                      Storage:{" "}
                      {data.storage.find((s) => s.account_id === account.id)
                        ?.bytes ?? 0}
                      /{account.usage_limits.storage_bytes} bytes
                      <br />
                      Reserved token units: {usage?.estimated_tokens ?? 0}/
                      {account.usage_limits.estimated_tokens}
                    </p>
                    {
                      <button
                        className="button outline"
                        onClick={() => account.account_type === "DEMO" ? document.getElementById("demo-access")?.scrollIntoView({behavior:"smooth"}) : select(account)}
                      >
                        Manage account
                      </button>
                    }
                  </article>
                );
              })}
          </div>
          <button
            className="button outline"
            onClick={() => {
              setTarget("");
              setOperation("create");
              setName("");
              setNotes("");
              setLimits({ ...DEFAULT_LIMITS });
              setPermissions([...CAPABILITIES]);
              setConfirmation(undefined);
            }}
          >
            Create an account
          </button>
          <form className="panel admin-form" onSubmit={submit}>
            <h2>
              {confirmation
                ? "Review and confirm"
                : target
                  ? "Manage access"
                  : "Provision an independent workspace"}
            </h2>
            {!confirmation ? (
              <>
                {target ? (
                  <>
                    <p>
                      Selected account: <code>{target}</code>
                    </p>
                    <label>
                      Operation
                      <select
                        value={operation}
                        onChange={(e) => setOperation(e.target.value)}
                      >
                        {(target === "owner"
                          ? ["update"]
                          : [
                              "update",
                              "suspend",
                              "reactivate",
                              "rotate",
                              "revoke",
                              "reset",
                              "reset_demo",
                            ]
                        ).map((value) => (
                          <option key={value}>{value}</option>
                        ))}
                      </select>
                    </label>
                  </>
                ) : (
                  <label>
                    Account class
                    <select
                      value={kind}
                      onChange={(e) => setKind(e.target.value)}
                    >
                      <option>USER</option>
                    </select>
                  </label>
                )}
                {["create", "update"].includes(operation) && (
                  <>
                    <label>
                      Account name
                      <input
                        required
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <label>
                      Operational notes
                      <textarea
                        maxLength={2000}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </label>
                    <fieldset>
                      <legend>Monthly allowances and capacity</legend>
                      {Object.entries(limits).map(([label, value]) => (
                        <label key={label}>
                          {label.replaceAll("_", " ")}
                          <input
                            type="number"
                            min={0}
                            max={1000000000}
                            value={value}
                            onChange={(e) =>
                              setLimits({
                                ...limits,
                                [label]: Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      ))}
                    </fieldset>
                    <fieldset>
                      <legend>Feature permissions</legend>
                      {CAPABILITIES.map((permission) => (
                        <label key={permission}>
                          <input
                            type="checkbox"
                            checked={permissions.includes(permission)}
                            onChange={(e) =>
                              setPermissions(
                                e.target.checked
                                  ? [...permissions, permission]
                                  : permissions.filter((p) => p !== permission),
                              )
                            }
                          />
                          {CAPABILITY_LABELS[permission]}
                        </label>
                      ))}
                    </fieldset>
                  </>
                )}
                {["create", "rotate"].includes(operation) && (
                  <label>
                    Chosen Golden Key
                    <input
                      aria-label="Chosen Golden Key"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={12}
                      maxLength={128}
                      value={chosenKey}
                      onChange={(e) => setChosenKey(e.target.value)}
                    />
                    <small>
                      {(operation==="create"?kind:data?.accounts.find(a=>a.id===target)?.account_type)==="DEMO" ? "Demo keys: 12–128 characters; mixed character types are optional. " : "12–128 characters with varied upper/lowercase letters, numbers and symbols. "}Keys are never displayed or stored in
                      plaintext. Deliver the chosen key privately yourself.
                    </small>
                  </label>
                )}
              </>
            ) : (
              <>
                <p>
                  {confirmation.operation} · {confirmation.target ?? name}
                </p>
                <p>{confirmation.consequences}</p>
                {confirmation.counts && (
                  <pre>{JSON.stringify(confirmation.counts, null, 2)}</pre>
                )}
                <p>
                  Expires {new Date(confirmation.expiresAt).toLocaleString()}
                </p>
                {confirmation.target && (
                  <label>
                    Type the exact account ID to confirm
                    <input
                      required
                      value={exact}
                      onChange={(e) => setExact(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                )}
                <button
                  type="button"
                  className="button outline"
                  onClick={() => setConfirmation(undefined)}
                >
                  Cancel
                </button>
              </>
            )}
            <label>
              Your ADMIN Golden Key
              <input
                type="password"
                required
                autoComplete="off"
                maxLength={128}
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <button className="button primary" disabled={busy || !key}>
              {busy
                ? "Verifying…"
                : confirmation
                  ? "Verify and execute"
                  : "Verify and preview"}
            </button>
          </form>
          <section className="panel"><h2>Security activity</h2><p>Recent authentication metadata only; no submitted keys or private workspace content.</p>{data.security.map(event=><p key={event.id}>{new Date(event.created_at).toLocaleString()} · {event.event.replaceAll("_"," ")} · {event.result} · {event.account_id??"Unresolved login"}</p>)}</section>
          <section className="panel">
            <h2>Administrative audit</h2>
            {data.audit.map((event) => (
              <p key={event.id}>
                {new Date(event.created_at).toLocaleString()} ·{" "}
                {event.operation} · {event.target_id}
              </p>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
