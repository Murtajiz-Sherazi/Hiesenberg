"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import type { Account } from "@/domain/accounts";
const Identity = createContext<Account | undefined>(undefined);
export function useAccount() {
  return useContext(Identity);
}
export function AccountIdentity({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account>();
  const [allowance, setAllowance] = useState<{
    period: string;
    usage: { chat: number; research: number } | null;
  }>();
  const banner = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!banner.current) return;
    const sync = () =>
      document.documentElement.style.setProperty(
        "--identity-offset",
        `${banner.current?.getBoundingClientRect().height ?? 0}px`,
      );
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(banner.current);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--identity-offset");
    };
  }, [account]);
  useEffect(() => {
    let current = true;
    void fetch("/api/account", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          location.replace("/login");
          return;
        }
        if (!response.ok) return;
        const data = await response.json();
        if (current) {
          setAccount(data.account);
          setAllowance({ period: data.period, usage: data.usage });
        }
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  return (
    <Identity.Provider value={account}>
      {account && (
        <aside
          ref={banner}
          className={`account-identity ${account.account_type === "DEMO" ? "demo-identity" : ""}`}
          aria-label="Account identity"
        >
          <span>
            {account.account_type === "DEMO"
              ? "DEMO EXPERIENCE — FICTIONAL DATA"
              : account.display_name}
          </span>
          {account.account_type === "DEMO" && (
            <small>
              Read-only showcase · scripted Professor · no billable AI
            </small>
          )}
          {account.account_type === "USER" && (
            <small>
              {allowance?.period} UTC · Chat {allowance?.usage?.chat ?? 0}/
              {account.usage_limits.chat} · Research{" "}
              {allowance?.usage?.research ?? 0}/{account.usage_limits.research}
            </small>
          )}
          {account.account_type === "ADMIN" && (
            <><a href="/admin">Admin Control Center ↗</a>{account.id === "owner" && <a href="/connect/telegram">Telegram ↗</a>}</>
          )}
          <button
            onClick={async () => {
              const response = await fetch("/api/auth/logout", {
                method: "POST",
              });
              if (response.ok) {try{localStorage.setItem("heisenberg:auth",crypto.randomUUID());}catch{}location.replace("/login");}
            }}
          >
            Sign out
          </button>
        </aside>
      )}
      {children}
    </Identity.Provider>
  );
}
