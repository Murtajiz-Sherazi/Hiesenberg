import { createHash } from "node:crypto";

// Explicit content allowlist: credentials, settings, approvals and security logs
// are never available to the AI deletion tool.
export const CONTENT_COLLECTIONS = {
  goal: "goals",
  mini_goal: "miniGoals",
  task: "tasks",
  proof: "proofs",
  activity: "activities",
  commitment: "commitments",
  idea: "ideas",
  inbox: "inboxItems",
  research: "researchProjects",
  research_finding: "researchFindings",
  research_source: "researchSources",
  decision: "decisions",
  memory: "memories",
  pattern: "patterns",
  experiment: "experiments",
  notification: "notifications",
  intervention: "interventions",
  recovery: "recoveryRecords",
  goal_snapshot: "goalHealthSnapshots",
} as const;
type RecordData = { id: string; [key: string]: unknown };
type ContentState = Record<string, unknown>;

export function deletionPlan(
  database: ContentState,
  objectType: string,
  objectId: string,
) {
  if (!Object.hasOwn(CONTENT_COLLECTIONS, objectType))
    throw new Error("This record type cannot be deleted.");
  const collection =
    CONTENT_COLLECTIONS[objectType as keyof typeof CONTENT_COLLECTIONS];
  const records = (name: string) => (database[name] ?? []) as RecordData[];
  if (!records(collection).some((record) => record.id === objectId))
    throw new Error("Record not found.");
  const ids = new Set([objectId]);
  const selected = new Map<string, RecordData[]>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const name of Object.values(CONTENT_COLLECTIONS)) {
      const matches = records(name).filter(
        (record) =>
          ids.has(record.id) ||
          Object.entries(record).some(
            ([key, value]) =>
              (/Id$/.test(key) &&
                typeof value === "string" &&
                ids.has(value)) ||
              (/Ids$/.test(key) &&
                Array.isArray(value) &&
                value.some((id) => typeof id === "string" && ids.has(id))),
          ),
      );
      selected.set(name, matches);
      for (const record of matches)
        if (!ids.has(record.id)) {
          ids.add(record.id);
          changed = true;
        }
    }
  }
  const affected = Object.fromEntries(
    [...selected].filter(([, rows]) => rows.length),
  );
  const digest = createHash("sha256")
    .update(JSON.stringify(affected))
    .digest("hex");
  return {
    digest,
    ids,
    counts: Object.fromEntries(
      Object.entries(affected).map(([name, rows]) => [name, rows.length]),
    ),
  };
}
