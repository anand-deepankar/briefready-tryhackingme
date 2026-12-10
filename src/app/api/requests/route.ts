import { isOwner, ownerConfigured } from "@/lib/server/owner";
import { listEntries, storageMode } from "@/lib/server/store";

/** The shared history: everyone can see it; only the owner can change it. */
export async function GET() {
  const [entries, owner] = await Promise.all([listEntries(), isOwner()]);
  return Response.json(
    { entries, owner, ownerConfigured: ownerConfigured(), storage: storageMode },
    { headers: { "Cache-Control": "no-store" } },
  );
}
