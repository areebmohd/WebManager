import test from "node:test";
import assert from "node:assert/strict";
import { migrate, validate, balance, schedule } from "../src/lib/work.js";

function testWorkspace() {
  return migrate({
    version: 1,
    projects: [
      {
        ...old,
        billing: "2027-01-01",
        tasks: [false, true, false, false].map((done, i) => ({
          name: "Task " + i,
          due: "2027-01-0" + (4 - i),
          done,
        })),
      },
    ],
  });
}
const old = {
  id: "one",
  client: "Institute",
  phone: "123",
  site: "Portal",
  stage: "In progress",
  fee: "1000.50",
  monthly: "500",
  type: "Academic Website",
  tasks: [{ name: "Review", done: false }],
  payments: [
    { amount: "500.25", date: "2026-01-01", kind: "Project" },
    { amount: "200", date: "2026-02-01", kind: "Maintenance" },
  ],
};
test("old backups group multiple sites for one client and keep payment categories separate", () => {
  const db = migrate({ version: 1, projects: [old, { ...old, id: "two" }] });
  assert.equal(db.clients.length, 1);
  assert.equal(db.tasks.length, 2);
  assert.equal(balance(db.projects[0], db.payments), 50025);
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(db))), db);
});
test("protect linked records, project prices and backup shape", () => {
  const db = testWorkspace();
  assert.throws(() => validate({ ...db, clients: [] }));
  assert.throws(() => validate({ ...db, projects: [] }));
  assert.throws(() => validate({ ...db, tasks: [...db.tasks, ...db.tasks] }));
  db.projects[0].fee = "0";
  assert.throws(() => validate(db));
});
test("only open tasks and relevant project deadlines appear in order", () => {
  const db = testWorkspace();
  const list = schedule(db);
  assert.equal(list.filter((x) => x.label === "Task").length, 3);
  assert.equal(list.filter((x) => x.label === "Maintenance").length, 1);
  assert.deepEqual(
    list.map((x) => x.date),
    list.map((x) => x.date).sort(),
  );
  db.projects.forEach((p) => (p.stage = "Closed"));
  assert.equal(schedule(db).filter((x) => x.key === "projects").length, 0);
});
test("reject invalid amounts, dates and unsafe URLs in imports", () => {
  const db = testWorkspace();
  for (const [field, value] of [
    ["url", "javascript:alert(1)"],
    ["fee", "-1"],
    ["billing", "2026-02-30"],
  ]) {
    assert.throws(() =>
      validate({
        ...db,
        projects: db.projects.map((p) => ({ ...p, [field]: value })),
      }),
    );
  }
});
