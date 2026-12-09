"use client";
import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { ChatMessage, Conversation } from "@/application/conversations";
import type { ApprovalRequest } from "@/domain/entities";
import { useAccount } from "@/components/AccountIdentity";
import { DemoProfessor } from "@/components/DemoProfessor";
import { fetchJSON } from "@/lib/clientApi";
import { appendTextAttachment } from "@/lib/textAttachment";
import { SafeMarkdown } from "@/components/SafeMarkdown";

async function api<T>(path: string, body?: unknown): Promise<T> {
 return fetchJSON<T>(path,body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
}

function PersonalProfessorWorkspace({
  icon,
  goalId,
  onChanged,
  onState,
}: {
  icon: ReactNode;
  goalId?: string;
  onChanged: () => Promise<void>;
  onState: (
    state:
      | "standby"
      | "thinking"
      | "online"
      | "executing"
      | "approval"
      | "unavailable",
  ) => void;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<"chat" | "approvals">("chat");
  const [threads, setThreads] = useState<
    Array<Pick<Conversation, "id" | "title">>
  >([]);
  const [thread, setThread] = useState<Conversation>();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const refreshVersion=useRef(0);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [verification, setVerification] = useState("");
  const [assistantName, setAssistantName] = useState("Professor Heisenberg");
  const [responseMode,setResponseMode]=useState<"fast"|"balanced"|"deep">("fast");
  const [attaching,setAttaching]=useState(false);
  const attachment=useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const currentThread = useRef(thread);
  currentThread.current = thread;

  useEffect(() => {
    const reveal = () => setOpen(true);
    window.addEventListener("heisenberg:professor", reveal);
    return () => window.removeEventListener("heisenberg:professor", reveal);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.focus = String(open);
    return () => {
      delete document.documentElement.dataset.focus;
    };
  }, [open]);
  useEffect(() => {
    if (approvals.length && !sending && !error) onState("approval");
  }, [approvals.length, sending, error, onState]);
  async function refresh(id?: string) {
    const version=++refreshVersion.current;
    setLoading(true);setError("");setWarning("");
    try {
      const [list,pending,prefs]=await Promise.all([
        api<typeof threads>("/api/conversations"),
        api<ApprovalRequest[]>("/api/approvals").catch(()=>undefined),
        api<Array<{key:string;value:string}>>("/api/settings").catch(()=>undefined),
      ]);
      if(version!==refreshVersion.current)return;
      const selected=id||thread?.id||list[0]?.id;
      const next=selected?await api<Conversation>(`/api/conversations/${selected}`):await api<Conversation>("/api/conversations",{});
      if(version!==refreshVersion.current)return;
      setThread(next);setThreads(list.length?list:[next]);
      if(pending)setApprovals(pending);
      if(!pending||!prefs)setWarning("Your conversation is available. Some preferences or approval details could not refresh.");
      const displayName=prefs?.find(item=>item.key==="ui.professor.name")?.value;
      if(displayName){try{setAssistantName(String(JSON.parse(displayName)).slice(0,60));}catch{setAssistantName(displayName.slice(0,60));}}
    } catch(cause){if(version===refreshVersion.current)setError(cause instanceof Error?cause.message:"Unable to load workspace.");}
    finally{if(version===refreshVersion.current)setLoading(false);}
  }
  useEffect(() => {
    if (open && !locked.current) void refresh();
  }, [open]); // Load only on explicit workspace open.
  useEffect(() => {
    if (!open || !thread?.id) return;
    const id = thread.id;
    let active = true, pending = false, delay = 8000;
    let timer: number | undefined;
    const schedule = () => {
      if (active && document.visibilityState === "visible") timer = window.setTimeout(() => void poll(), delay);
    };
    const poll = async () => {
      if (pending || !active || document.visibilityState !== "visible") return;
      if (locked.current) { schedule(); return; }
      pending = true;
      const version = refreshVersion.current;
      try {
        const next = await api<Conversation>(`/api/conversations/${id}`);
        delay = next.updatedAt > (currentThread.current?.updatedAt ?? "") ? 8000 : Math.min(60000, delay * 2);
        if (active && !locked.current && version === refreshVersion.current) {
          setThread(current => current?.id === id && next.updatedAt > current.updatedAt ? next : current);
        }
      } catch { delay = Math.min(120000, delay * 2); /* Preserve the visible history and draft. */ }
      finally { pending = false; schedule(); }
    };
    const resume = () => { window.clearTimeout(timer); delay = 8000; void poll(); };
    schedule();
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => { active = false; window.clearTimeout(timer); window.removeEventListener("focus", resume); document.removeEventListener("visibilitychange", resume); };
  }, [open, thread?.id]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [thread?.messages.length, sending]);

  async function newThread() {
    if(locked.current||loading||attaching)return;
    locked.current=true;setLoading(true);
    try{const created=await api<Conversation>("/api/conversations",{});setThread(created);setThreads(current=>[created,...current]);setSearch("");setError("");setWarning("");}
    catch(cause){setError(cause instanceof Error?cause.message:"Unable to create conversation.");}
    finally{locked.current=false;setLoading(false);}
  }
  async function send(content: string, id = crypto.randomUUID()) {
    if (!thread || !content.trim() || locked.current || attaching) return;
    locked.current = true;
    setSending(true);
    setError("");setWarning("");
    onState("thinking");
    const currentId = thread.id;
    const optimistic: ChatMessage = {
      id,
      role: "user",
      content,
      createdAt: new Date().toISOString(),
      status: "pending",
    };
    setThread((current) =>
      current
        ? {
            ...current,
            messages: current.messages.some((message) => message.id === id)
              ? current.messages.map((message) =>
                  message.id === id ? optimistic : message,
                )
              : [...current.messages, optimistic],
          }
        : current,
    );
    setInput("");
    try {
      const result = await api<{ thread: Conversation }>("/api/ai/chat", {
        threadId: currentId,
        requestId: id,
        message: content,
        goalId,
        mode:responseMode,
      });
      setThread(result.thread);
      onState("online");
      setThreads(current=>current.map(item=>item.id===result.thread.id?{id:item.id,title:result.thread.title}:item));
      void Promise.allSettled([api<ApprovalRequest[]>("/api/approvals").then(setApprovals),onChanged()]).then(results=>{if(results.some(item=>item.status==="rejected"))setWarning("Your reply is saved. Some workspace details could not refresh; use Reload saved workspace to retry.");});
    } catch (cause) {
      onState("unavailable");
      setError(
        cause instanceof Error
          ? cause.message
          : "Message failed. Retry with the same request ID.",
      );
      setThread((current) =>
        current
          ? {
              ...current,
              messages: current.messages.map((message) =>
                message.id === id ? { ...message, status: "failed" } : message,
              ),
            }
          : current,
      );
    } finally {
      locked.current = false;
      setSending(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void send(input.trim());
  }
  async function decide(
    approval: ApprovalRequest,
    status: "approved" | "rejected",
  ) {
    if (!verification || locked.current) return;
    locked.current = true;
    setSending(true);
    setError("");
    onState("executing");
    try {
      await api(`/api/approvals/${encodeURIComponent(approval.id)}/decide`, {
        status,
        key: verification,
      });
      await refresh();
      onState("online");
      try { await onChanged(); } catch { setWarning("Your approval was saved. Some workspace details could not refresh."); }
    } catch (cause) {
      onState("unavailable");
      setError(cause instanceof Error ? cause.message : "Approval failed.");
    } finally {
      setVerification("");
      locked.current = false;
      setSending(false);
    }
  }

  return (
    <div className="professor-dock">
      {open && (
        <section
          id="professor-workspace"
          className={`professor-panel ${expanded ? "expanded" : ""}`}
          aria-label="Professor workspace"
        >
          <div className="professor-header">
            <div className="professor-identity">
              {icon}
              <div>
                <strong>{assistantName}</strong>
                <small role="status">
                  {sending
                    ? "Processing request"
                    : loading
                      ? "Retrieving saved workspace"
                      : "Private workspace"}
                </small>
              </div>
            </div>
            <button
              className="icon-button light"
              onClick={() => setExpanded((value) => !value)}
              aria-label={
                expanded ? "Reduce chat workspace" : "Expand chat workspace"
              }
            >
              ⤢
            </button>
            <button
              className="icon-button light"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
            >
              ×
            </button>
          </div>
          <div className="workspace-tabs">
            <button
              onClick={() => setTab("chat")}
              aria-pressed={tab === "chat"}
            >
              Conversations
            </button>
            <button
              onClick={() => {
                setTab("approvals");
                if(!locked.current)void refresh();
              }}
              aria-pressed={tab === "approvals"}
            >
              Approvals ({approvals.length})
            </button>
            <button
              onClick={() => void refresh()}
              disabled={sending || loading || attaching}
              aria-label="Reload saved workspace"
            >
              ↻
            </button>
          </div>
          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}
          {warning && <p className="notice" role="status">{warning}</p>}
          {tab === "chat" ? (
            <>
              <div className="thread-controls">
                <label className="response-mode">Response depth<select aria-label="AI response depth" value={responseMode} disabled={sending} onChange={event=>setResponseMode(event.target.value as "fast"|"balanced"|"deep")}><option value="fast">Fast</option><option value="balanced">Balanced</option><option value="deep">Deep reasoning</option></select></label>
                <select
                  aria-label="Conversation"
                  value={thread?.id || ""}
                  disabled={sending || loading || attaching}
                  onChange={(event) => {
                    setSearch("");
                    void refresh(event.target.value);
                  }}
                >
                  {threads.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => void newThread()}
                  disabled={sending || loading || attaching}
                >
                  New
                </button>
              </div>
              <input
                className="conversation-search"
                aria-label="Search this conversation"
                placeholder="Search this conversation"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <div
                className="chat-messages"
                aria-label="Saved messages"
                aria-live="polite"
              >
                {!thread?.messages.length && (
                  <p>
                    Your conversation is saved privately across devices. What
                    are we working on?
                  </p>
                )}
                {thread?.messages
                  .filter((message) =>
                    message.content
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((message) => (
                    <article
                      key={message.id}
                      className={`chat-bubble ${message.role}`}
                    >
                      <span className="chat-role">
                        {message.role === "assistant" ? "PROFESSOR" : "YOU"}
                      </span>
                      <SafeMarkdown text={message.content} />
                      <time dateTime={message.createdAt}>
                        {new Date(message.createdAt).toLocaleString()}
                      </time>
                      {message.actions?.map((action, index) => (
                        <div
                          className={`action-receipt ${action.status}`}
                          key={index}
                        >
                          <strong>{action.status.replaceAll("_", " ")}</strong>{" "}
                          · {action.action}
                          <br />
                          {action.message}
                          {action.approvalId && (
                            <button onClick={() => setTab("approvals")}>
                              Review authorization
                            </button>
                          )}
                        </div>
                      ))}
                      {(message.status === "failed" ||
                        (message.status === "pending" &&
                          Date.now() - Date.parse(message.createdAt) >
                            120000)) && (
                        <button
                          disabled={sending}
                          onClick={() => void send(message.content, message.id)}
                        >
                          Retry saved message
                        </button>
                      )}
                    </article>
                  ))}
                {sending && (
                  <p role="status">Professor is processing your request…</p>
                )}
                <div ref={end} />
              </div>
              <form className="chat-form" onSubmit={submit}>
                <div className="chat-tools"><button type="button" className="attach-text" disabled={sending||loading||attaching} onClick={()=>attachment.current?.click()}>{attaching?"Reading text…":"＋ Attach text"}</button><span>TXT · MD · CSV · JSON. Included in your next message.</span><input ref={attachment} type="file" accept=".txt,.md,.csv,.json" aria-label="Attach text file" hidden onChange={async event=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;setAttaching(true);setError("");try{if(file.size>65536)throw Error("Choose a text file smaller than 64 KB.");const text=await file.text();setInput(appendTextAttachment(input,file.name,text,file.size));composer.current?.focus();}catch(cause){setError(cause instanceof Error?cause.message:"Unable to read text file.");}finally{setAttaching(false);}}}/></div>
                <textarea
                  ref={composer}
                  value={input}
                  maxLength={8000}
                  disabled={attaching}
                  rows={2}
                  onChange={(event) => {
                    setInput(event.target.value);
                    event.target.style.height = "auto";
                    event.target.style.height = `${Math.min(180, event.target.scrollHeight)}px`;
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      if (!sending && !loading && thread)
                        event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  placeholder="Ask the Professor…"
                  aria-label="Message Professor Heisenberg"
                />
                <small className="composer-count" aria-live="off">{input.length.toLocaleString()} / 8,000 · Enter to send · Shift+Enter for a new line</small>
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={sending || loading || attaching || !thread || !input.trim()}
                >
                  ↑
                </button>
              </form>
            </>
          ) : (
            <div className="chat-messages">
              <p>
                Ordinary proposals can be approved in the same conversation. Deletion and sensitive changes require your Golden Key here. Approval and execution are recorded together.
              </p>
              <label>
                Golden Key
                <input
                  type="password"
                  autoComplete="off"
                  value={verification}
                  onChange={(event) => setVerification(event.target.value)}
                />
              </label>
              {!approvals.length && <p>No pending approvals.</p>}
              {approvals.map((approval) => (
                <article className="approval-card" key={approval.id}>
                  <h3>{approval.title}</h3>
                  <p>{approval.description}</p>
                  {approval.impact && <p>{approval.impact}</p>}
                  {approval.reversible === false && <strong>This action cannot be undone.</strong>}
                  <details>
                    <summary>Review exact proposed change</summary>
                    <pre>{approval.proposedChange}</pre>
                  </details>
                  <small>
                    Expires{" "}
                    {new Date(
                      approval.expiresAt ||
                        Date.parse(approval.createdAt) + 900000,
                    ).toLocaleString()}
                  </small>
                  <div className="form-actions">
                    <button
                      disabled={sending || !verification}
                      onClick={() => void decide(approval, "rejected")}
                    >
                      Reject
                    </button>
                    <button
                      disabled={sending || !verification}
                      onClick={() => void decide(approval, "approved")}
                    >
                      Verify and execute
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
      <button
        className="professor-launcher"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="professor-workspace"
      >
        {icon}
        <span>
          <small>YOUR AI PARTNER</small>
          <strong>{open ? "Close Professor" : "Ask the Professor"}</strong>
        </span>
      </button>
    </div>
  );
}

export function ProfessorWorkspace(props: Parameters<typeof PersonalProfessorWorkspace>[0]) { const account=useAccount(); return account?.account_type==="DEMO" ? <DemoProfessor icon={props.icon} /> : <PersonalProfessorWorkspace {...props} />; }
