import "server-only";
import { DEFAULT_VJ_PARAMS, mergeVJParams, type VJParams } from "@/lib/vj-params";

const EDGE_CONFIG_KEY = "vj-params";
// Dev/local fallback only — never read on Vercel (the filesystem there is
// read-only and not shared across instances). Gitignored.
const LOCAL_FALLBACK_FILE = ".vj-overrides.local.json";

/**
 * Reads the room's currently-saved look. Tries Vercel Edge Config first
 * (the real, "plug and play" production path — see docs/vj-setup.md for
 * the one-time Vercel dashboard setup this needs), then falls back to a
 * local JSON file for development before that's configured, then finally
 * to the room's original hardcoded defaults if nothing has ever been
 * saved at all.
 */
export async function getSavedVJParams(): Promise<VJParams> {
  if (process.env.EDGE_CONFIG) {
    try {
      const { get } = await import("@vercel/edge-config");
      const saved = await get<Partial<VJParams>>(EDGE_CONFIG_KEY);
      if (saved) return mergeVJParams(saved);
    } catch (err) {
      console.error("[vj-persistence] Edge Config read failed:", err);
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
 * Vercel Edge Config via its REST API (the Edge Config SDK itself is
 * read-only) — requires EDGE_CONFIG_ID and VERCEL_API_TOKEN env vars, set
 * up once in the Vercel dashboard. Locally, without those, it just writes
 * the local fallback JSON file so the whole flow is testable with
 * `npm run dev` before Edge Config is wired up.
 */
export async function saveVJParams(params: VJParams): Promise<void> {
  const edgeConfigId = process.env.EDGE_CONFIG_ID;
  const apiToken = process.env.VERCEL_API_TOKEN;

  if (edgeConfigId && apiToken) {
    const res = await fetch(
      `https://api.vercel.com/v1/edge-config/${edgeConfigId}/items`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          items: [{ operation: "upsert", key: EDGE_CONFIG_KEY, value: params }],
        }),
      }
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Edge Config write failed (${res.status}): ${body}`);
    }
    return;
  }

  const fs = await import("fs/promises");
  const path = await import("path");
  const file = path.join(process.cwd(), LOCAL_FALLBACK_FILE);
  await fs.writeFile(file, JSON.stringify(params, null, 2), "utf-8");
}
