import { createHash } from "node:crypto";
import {
  canBulkDeleteContact,
  canDeleteContact,
  phoneNumber,
} from "./leads.js";

export function contactFingerprints(row) {
  const phone = phoneNumber(row.phone);
  const email = row.email?.trim().toLowerCase();
  return [phone && "phone:" + phone, email && "email:" + email]
    .filter(Boolean)
    .map((value) =>
      createHash("sha256")
        .update("wm-deleted-v1:" + value)
        .digest("hex"),
    );
}

// Legacy Sent rows have a date only. For other undated statuses the last
// workspace save is the latest possible time the status could have changed.
export function stampStatuses(current, leads, time = Date.now()) {
  const before = new Map(
    (current?.data?.leads ?? []).map((row) => [row.id, row]),
  );
  const changed = [];
  for (const row of leads) {
    const old = before.get(row.id);
    let since;
    if (["Sent", "Not on WhatsApp"].includes(row.outcome)) {
      const same =
        old?.outcome === row.outcome &&
        phoneNumber(old.phone) === phoneNumber(row.phone);
      const legacy =
        same && row.outcome === "Sent" && old.sent
          ? Date.parse(old.sent + "T00:00:00+05:30")
          : NaN;
      since = same
        ? old.statusSince || legacy || Number(new Date(current.saved)) || time
        : time;
    }
    if (row.statusSince === since) continue;
    changed.push([row.id, since ?? null]);
    if (since) row.statusSince = since;
    else delete row.statusSince;
  }
  return changed;
}

// Only explicit deletions count. Conversion and workspace replacement also remove leads.
export function checkContactChanges(
  current,
  leads,
  { deletedLeadIds = [], importContacts = false, bulkDelete = false },
) {
  const before = new Map(
    (current.data?.leads ?? []).map((row) => [row.id, row]),
  );
  const after = new Set(leads.map((row) => row.id));
  if (
    !Array.isArray(deletedLeadIds) ||
    deletedLeadIds.some((id) => !before.has(id) || after.has(id))
  )
    return { error: "Invalid contact deletion. Refresh and try again." };
  if (deletedLeadIds.some((id) => !canDeleteContact(before.get(id))))
    return { error: "New and Interested contacts cannot be deleted." };
  if (bulkDelete || deletedLeadIds.length > 1) {
    const rows = deletedLeadIds.map((id) => ({ ...before.get(id) }));
    stampStatuses(current, rows);
    if (rows.some((row) => !canBulkDeleteContact(row)))
      return {
        error:
          "Wait seven days after marking a contact Sent or Not on WhatsApp before bulk deletion.",
      };
  }
  const addedKeys = deletedLeadIds.flatMap((id) =>
    contactFingerprints(before.get(id)),
  );
  const blocked = new Set([
    ...(current.deletedContactKeys ?? []),
    ...addedKeys,
  ]);
  const skippedIds = [];
  if (blocked.size)
    for (const row of leads) {
      const previous = before.get(row.id);
      if (
        previous &&
        previous.phone === row.phone &&
        previous.email === row.email
      )
        continue;
      const original = previous ? contactFingerprints(previous) : [];
      if (
        contactFingerprints(row).some(
          (key) => blocked.has(key) && !original.includes(key),
        )
      ) {
        if (importContacts !== true || previous)
          return {
            error:
              "This phone number or email belongs to a previously deleted contact.",
          };
        skippedIds.push(row.id);
      }
    }
  const skip = new Set(skippedIds);
  return {
    addedKeys,
    skippedIds,
    leads: skip.size ? leads.filter((row) => !skip.has(row.id)) : leads,
  };
}
