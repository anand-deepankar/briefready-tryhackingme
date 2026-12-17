import { demoEnabled, demoPassword, ownerConfigured, signedInAs } from "@/lib/server/owner";
import { listEntries, storageMode } from "@/lib/server/store";

/** The shared history: everyone can see it; only the owner (or the demo owner, for demo requests) can change it. */
export async function GET() {
  const [entries, role] = await Promise.all([listEntries(), signedInAs()]);
  return Response.json(
    {
      entries,
      owner: role === "owner",
      role,
      ownerConfigured: ownerConfigured(),
      demo: demoEnabled() ? { password: demoPassword() } : null,
      storage: storageMode,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
