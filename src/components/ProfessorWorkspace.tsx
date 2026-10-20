"use client";
import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { ChatMessage, Conversation } from "@/application/conversations";
import type { ApprovalRequest } from "@/domain/entities";
import { useAccount } from "@/components/AccountIdentity";
import { DemoProfessor } from "@/components/DemoProfessor";
import { SafeMarkdown } from "@/components/SafeMarkdown";

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    cache: "no-store",
    ...(body !== undefined
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || `Request failed (${response.status}).`);
  return data as T;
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
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [verification, setVerification] = useState("");
  const [assistantName, setAssistantName] = useState("Professor Heisenberg");
  const locked = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);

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
    setLoading(true);
    setError("");
    try {
      const list = await api<typeof threads>("/api/conversations");
      setThreads(list);
      if (id || thread?.id || list[0]?.id)
        setThread(
          await api<Conversation>(
            `/api/conversations/${id || thread?.id || list[0].id}`,
          ),
        );
      else {
        const created = await api<Conversation>("/api/conversations", {});
        setThread(created);
        setThreads([created]);
      }
      setApprovals(await api<ApprovalRequest[]>("/api/approvals"));
      const preferences =
        await api<Array<{ key: string; value: string }>>("/api/settings");
      const displayName = preferences.find(
        (item) => item.key === "ui.professor.name",
      )?.value;
      if (displayName) {
        try {
          setAssistantName(String(JSON.parse(displayName)).slice(0, 60));
        } catch {
          setAssistantName(displayName.slice(0, 60));
        }
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load workspace.",
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (open) void refresh();
  }, [open]); // Load only on explicit workspace open.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [thread?.messages.length, sending]);

  async function newThread() {
    if (locked.current || loading) return;
    try {
      const created = await api<Conversation>("/api/conversations", {});
      setThread(created);
      setThreads((current) => [created, ...current]);
      setSearch("");
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to create conversation.",
      );
    }
  }
  async function send(content: string, id = crypto.randomUUID()) {
    if (!thread || !content.trim() || locked.current) return;
    locked.current = true;
    setSending(true);
    setError("");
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
      });
      setThread(result.thread);
      onState("online");
      setApprovals(await api<ApprovalRequest[]>("/api/approvals"));
      await onChanged();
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
      await onChanged();
      onState("online");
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
                void refresh();
              }}
              aria-pressed={tab === "approvals"}
            >
              Approvals ({approvals.length})
            </button>
            <button
              onClick={() => void refresh()}
              disabled={sending || loading}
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
          {tab === "chat" ? (
            <>
              <div className="thread-controls">
                <select
                  aria-label="Conversation"
                  value={thread?.id || ""}
                  disabled={sending || loading}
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
                  disabled={sending || loading}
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
                <textarea
                  ref={composer}
                  value={input}
                  maxLength={8000}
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
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={sending || loading || !thread || !input.trim()}
                >
                  ↑
                </button>
              </form>
            </>
          ) : (
            <div className="chat-messages">
              <p>
                Protected actions require your Golden Key again. Approval and
                execution are recorded together.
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
