// Browser-only request coordination: in-flight GETs only, never retained data.
const pending = new Map<string, Promise<unknown>>();
if (typeof window !== "undefined") {
  for (const event of ["heisenberg:locked", "heisenberg:unlocked"]) window.addEventListener(event, () => pending.clear());
}
export class ClientAPIError extends Error {
  constructor(message: string, public readonly status = 0) { super(message); }
}
export function fetchJSON<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const key = method === "GET" && Object.keys(init).length === 0 ? path : undefined;
  if (key && pending.has(key)) return pending.get(key) as Promise<T>;
  const execute = async (): Promise<T> => {
    let response: Response;
    try { response = await fetch(path,{cache:"no-store",...init,signal:init.signal || AbortSignal.timeout(65000)}); }
    catch { throw new ClientAPIError("Connection interrupted. Your saved records are preserved. Check the saved state before retrying a change."); }
    if (response.status === 401) {
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("heisenberg:locked"));
      throw new ClientAPIError("Your session needs verification. Unlock with your Golden Key to continue.",401);
    }
    let data: unknown;
    try { data = await response.json(); }
    catch { throw new ClientAPIError("The server returned an unreadable response. Check the saved state before retrying a change.",response.status); }
    if (!response.ok) {
      const message=data && typeof data === "object" && "error" in data && typeof data.error === "string" ? data.error : `Request failed (${response.status}). Please retry.`;
      throw new ClientAPIError(message,response.status);
    }
    return data as T;
  };
  const task=execute().finally(()=>{if(key && pending.get(key) === task)pending.delete(key);});
  if(key)pending.set(key,task);
  return task;
}
