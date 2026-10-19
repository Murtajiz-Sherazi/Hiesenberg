const test = require("node:test");
const assert = require("node:assert/strict");
const { createLoader } = require("./test-loader.cjs");
const { buildCalendarEntries, calendarDate, localDateKey } = createLoader()(
  "src/lib/calendar.ts",
);
test("calendar preserves date-only deadlines and links nested saved records without inventing history", () => {
  const goals = [
    {
      id: "g",
      name: "Goal",
      createdAt: "2026-10-01T12:00:00Z",
      targetDate: "2026-10-31",
      miniGoals: [
        {
          id: "m",
          name: "Milestone",
          tasks: [
            {
              id: "t",
              name: "Task",
              createdAt: "2026-10-02T12:00:00Z",
              deadline: "2026-10-20",
              completedAt: undefined,
            },
          ],
        },
      ],
    },
  ];
  const entries = buildCalendarEntries(goals, []);
  assert.equal(
    entries.find((e) => e.anchor === "task-t" && e.kind === "deadline").date,
    "2026-10-20",
  );
  assert.equal(entries.find((e) => e.anchor === "task-t").goalId, "g");
  assert.equal(
    entries.some((e) => e.kind === "completed"),
    false,
  );
  assert.equal(localDateKey(calendarDate("2026-01-01")), "2026-01-01");
});
test("calendar includes decisions and saved reports, rejects invalid dates and deduplicates deadline aliases", () => {
  const entries = buildCalendarEntries(
    [
      {
        id: "g",
        targetDate: "2026-10-20",
        deadline: "2026-10-20",
        createdAt: "bad date",
        miniGoals: [],
      },
    ],
    [{ id: "r", title: "Research", completedAt: "2026-10-19T12:00:00Z" }],
    [{ id: "d", title: "Decision", decidedAt: "2026-10-18T12:00:00Z" }],
    [
      {
        id: "2026-10",
        title: "Report October",
        savedAt: "2026-10-20T12:00:00Z",
      },
    ],
  );
  assert.equal(entries.length, 4);
  assert.equal(
    entries.find((e) => e.category === "Decision").anchor,
    "decision-d",
  );
  assert.equal(entries.find((e) => e.category === "Report").section, "reports");
  assert.equal(
    entries.find((e) => e.category === "Research").section,
    "research",
  );
  assert.equal(entries[0].category, "Decision");
});
