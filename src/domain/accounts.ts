export type AccountType = "ADMIN" | "DEMO" | "USER";
export type AccountStatus = "active" | "suspended" | "revoked";
export const CAPABILITIES = [
  "goals.read",
  "goals.write",
  "calendar.read",
  "calendar.write",
  "research.read",
  "research.execute",
  "professor.chat",
  "professor.actions",
  "memory.read",
  "memory.write",
  "reports.read",
] as const;
export type Capability = (typeof CAPABILITIES)[number];
export const CAPABILITY_LABELS: Record<Capability,string> = {
 "goals.read":"View goals and tasks", "goals.write":"Create and edit goals and tasks",
 "calendar.read":"View the calendar", "calendar.write":"Change deadlines and target dates",
 "research.read":"View research", "research.execute":"Create and run research",
 "professor.chat":"Chat with Professor", "professor.actions":"Let Professor propose and perform permitted actions",
 "memory.read":"Read personal memory", "memory.write":"Create and update personal memory", "reports.read":"View and create reports",
};
export interface Account {
  id: string;
  display_name: string;
  account_type: AccountType;
  status: AccountStatus;
  credential_version: number;
  permissions: string[];
  usage_limits: {
    chat: number;
    research: number;
    estimated_tokens: number;
    storage_bytes: number;
    jobs: number;
  };
  created_at: string;
  updated_at: string;
  last_login_at?: string;
  notes?: string;
}
export const DEFAULT_LIMITS = {
  chat: 1000,
  research: 50,
  estimated_tokens: 500000000,
  storage_bytes: 50000000,
  jobs: 250,
};
