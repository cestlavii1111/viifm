import "server-only";
import { DEFAULT_VJ_PARAMS, mergeVJParams, type VJParams } from "@/lib/vj-params";

const GLOBAL_CONFIG_KEY = "vj-params";
// Dev/local fallback only — never read on Vercel (the filesystem there is
// read-only and not shared across instances). Gitignored.
const LOCAL_FALLBACK_FILE = ".vj-overrides.local.json";

/**
 * Reads the room's currently-saved look. Tries Vercel Global Config first
 * (the real, "plug and play" production path — Edge Config's new name as
 * of 2026; see claude/project-status.md for the one-time Vercel dashboard
 * setup this needs), then falls back to a local JSON file for development
 * before that's configured, then finally to the room's original hardcoded
 * defaults if nothing has ever been saved at all.
 */
export async function getSavedVJParams(): Promise<VJParams> {
  // GLOBAL_CONFIG is what a store connected today sets; EDGE_CONFIG is
  // read too for forward/backward compatibility with the older name.
  if (process.env.GLOBAL_CONFIG || process.env.EDGE_CONFIG) {
    try {
      const { get } = await import("@vercel/global-config");
      const saved = await get<Partial<VJParams>>(GLOBAL_CONFIG_KEY);
      if (saved) return mergeVJParams(saved);
    } catch (err) {
      console.error("[vj-persistence] Global Config read failed:", err);
    }
  }

  try {
    const fs = await import("fs/promises");
    const path = await import("path");
    const file = path.join(process.cwd(), LOCAL_FALLBACK_FILE);
    const raw = await fs.readFile(file, "utf-8");
    return mergeVJParams(JSON.parse(raw) as Partial<VJParams>);
  } catch {
    // No local fallback file yet (or not running locally) — fine, defaults.
  }

  return DEFAULT_VJ_PARAMS;
}

/**
 * Saves a new look as the live default. In production this writes to
 * Vercel Global Config via its REST API (the SDK itself is read-only) —
 * requires GLOBAL_CONFIG_ID and VERCEL_API_TOKEN env vars, set up once in
 * the Vercel dashboard. Locally, without those, it just writes the local
 * fallback JSON file so the whole flow is testable with `npm run dev`
 * before Global Config is wired up.
 */
export async function saveVJParams(params: VJParams): Promise<void> {
  const globalConfigId = process.env.GLOBAL_CONFIG_ID || process.env.EDGE_CONFIG_ID;
  const apiToken = process.env.VERCEL_API_TOKEN;
  // Required only when the Global Config store lives under a Vercel Team
  // (ours does) rather than a personal/Hobby account — otherwise the
  // write API rejects the request. Find it under the team's Settings ->
  // General page ("Team ID") in the Vercel dashboard.
  const teamId = process.env.VERCEL_TEAM_ID;

  if (globalConfigId && apiToken) {
    const url = new URL(
      `https://api.vercel.com/v1/global-config/${globalConfigId}/items`
    );
    if (teamId) url.searchParams.set("teamId", teamId);

    const write = (operation: "create" | "update") =>
      fetch(url, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          items: [{ operation, key: GLOBAL_CONFIG_KEY, value: params }],
        }),
      });

    // "upsert" is documented but, as of this writing, 404s with "Item not
    // found" on a key that doesn't exist yet instead of creating it — so
    // try "update" first (the common case, once a look's been saved once)
    // and fall back to "create" only on that specific not-found error.
    // Diagnostic note: if "update" keeps 404ing even once the key visibly
    // exists in the dashboard, something odd is going on (stale read,
    // wrong store id, token/store mismatch) — surfacing BOTH attempts'
    // raw responses here (temporarily) so that's actually visible instead
    // of only ever showing the fallback's own error.
    let res = await write("update");
    if (!res.ok) {
      const updateBody = await res.text().catch(() => "");
      const looksMissing = res.status === 404 && /not.?found/i.test(updateBody);
      if (looksMissing) {
        const createRes = await write("create");
        if (!createRes.ok) {
          const createBody = await createRes.text().catch(() => "");
          throw new Error(
            `Global Config write failed — update: (${res.status}) ${updateBody} | create: (${createRes.status}) ${createBody}`
          );
        }
        return;
      }
      throw new Error(`Global Config write failed (${res.status}): ${updateBody}`);
    }
    return;
  }

  const fs = await import("fs/promises");
  const path = await import("path");
  const file = path.join(process.cwd(), LOCAL_FALLBACK_FILE);
  await fs.writeFile(file, JSON.stringify(params, null, 2), "utf-8");
}
