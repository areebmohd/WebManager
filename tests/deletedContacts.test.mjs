import test from "node:test";
import assert from "node:assert/strict";
import { canBulkDeleteContact } from "../src/lib/leads.js";
import {
  stampStatuses,
  checkContactChanges,
} from "../src/lib/deletedContacts.js";
const lead = {
  id: "a",
  outcome: "Sent",
  phone: "9876543210",
  email: "Test@example.com",
  notes: "private",
};
const owner = { data: { leads: [lead] } };
const removed = checkContactChanges(owner, [], { deletedLeadIds: ["a"] });
const saved = { data: { leads: [] }, deletedContactKeys: removed.addedKeys };
test("Reject single and mixed deletions of protected contacts", () => {
  for (const outcome of ["New", "Interested", undefined]) {
    const protectedLead = { ...lead, id: "b", outcome };
    const current = { data: { leads: [lead, protectedLead] } };
    for (const deletedLeadIds of [["b"], ["a", "b"]]) {
      assert.ok(checkContactChanges(current, [], { deletedLeadIds }).error);
    }
  }
});
test("Only deliberate removals store fingerprints", () => {
  assert.equal(removed.addedKeys.length, 2);
  for (const key of removed.addedKeys) assert.match(key, /^[a-f0-9]{64}$/);
  assert.deepEqual(checkContactChanges(owner, [], {}).addedKeys, []);
  assert.ok(
    checkContactChanges(owner, [lead], { deletedLeadIds: ["a"] }).error,
  );
});
test("Re-entry by phone, email or old backup is rejected", () => {
  for (const row of [
    lead,
    { id: "b", phone: "+91 98765-43210" },
    { id: "b", email: "test@EXAMPLE.com" },
  ])
    assert.ok(checkContactChanges(saved, [row], {}).error);
});
test("Mixed imports skip deleted leads and preserve unrelated rows", () => {
  const other = { id: "c", email: "other@example.com" };
  const result = checkContactChanges(saved, [lead, other], {
    importContacts: true,
  });
  assert.deepEqual(result.skippedIds, ["a"]);
  assert.deepEqual(result.leads, [other]);
});
test("A shared email does not prevent edits to existing records", () => {
  const row = { ...lead, id: "existing", phone: "9823456789" };
  const doc = { ...saved, data: { leads: [row] } };
  assert.ok(!checkContactChanges(doc, [{ ...row, notes: "edited" }], {}).error);
  assert.ok(
    checkContactChanges(doc, [{ ...row, phone: lead.phone }], {}).error,
  );
});

test("Bulk deletion waits exactly a week for Sent and Not on WhatsApp only", () => {
  const start = Date.now();
  for (const outcome of ["Sent", "Not on WhatsApp"]) {
    const row = { ...lead, outcome, statusSince: start };
    assert.equal(canBulkDeleteContact(row, start + 604800000 - 1), false);
    assert.equal(canBulkDeleteContact(row, start + 604800000), true);
    const current = { data: { leads: [row] } };
    assert.ok(
      checkContactChanges(current, [], {
        deletedLeadIds: ["a"],
        bulkDelete: true,
      }).error,
    );
    assert.ok(
      !checkContactChanges(current, [], { deletedLeadIds: ["a"] }).error,
    );
  }
  const declined = { ...lead, outcome: "Not interested" };
  assert.ok(canBulkDeleteContact(declined, start));
  assert.ok(
    !checkContactChanges({ data: { leads: [declined] } }, [], {
      deletedLeadIds: ["a"],
      bulkDelete: true,
    }).error,
  );
});
test("Status times survive edits and reset when changing status or number", () => {
  const start = Date.now();
  const current = { data: { leads: [{ ...lead, statusSince: start }] } };
  const rows = [{ ...lead, notes: "new text" }];
  stampStatuses(current, rows, start + 1);
  assert.equal(rows[0].statusSince, start);
  rows[0].outcome = "Not on WhatsApp";
  stampStatuses(current, rows, start + 2);
  assert.equal(rows[0].statusSince, start + 2);
  rows[0].outcome = "Sent";
  rows[0].phone = "9876543211";
  stampStatuses(current, rows, start + 3);
  assert.equal(rows[0].statusSince, start + 3);
});
test("Legacy unavailable contacts never inherit a stale sent date", () => {
  const old = { ...lead, sent: "2025-01-01" };
  const rows = [old, { ...old, id: "b", outcome: "Not on WhatsApp" }];
  const saved = new Date();
  stampStatuses({ data: { leads: structuredClone(rows) }, saved }, rows);
  assert.equal(rows[0].statusSince, Date.parse("2025-01-01T00:00:00+05:30"));
  assert.equal(rows[1].statusSince, saved.getTime());
});
