import { database } from "@/lib/mongodb";
import { receive } from "@/lib/enquiries";
import { notifyOwner } from "@/lib/notifyOwner";
export const runtime = "nodejs";
export async function POST(request) {
  return receive(request, {
    token: process.env.STARK_WEBHOOK_TOKEN,
    getBackups: async () => (await database()).collection("webmanager_backups"),
    notify: notifyOwner,
  });
}
