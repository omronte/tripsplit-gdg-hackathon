import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { SplitError } from "@/lib/money";
import { publishTripChange } from "@/server/realtime";
import { ActionError, type SessionUser } from "@/server/session";

export type ActionResult<T = null> =
  { ok: true; data: T } | { ok: false; error: string; code?: string; field?: string };

/** Run an action body and turn known failures into friendly results. */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ActionError) return { ok: false, error: e.message, code: e.code };
    if (e instanceof SplitError) return { ok: false, error: e.message, code: e.code };
    if (e instanceof ZodError) {
      const issue = e.issues[0];
      return {
        ok: false,
        error: issue?.message ?? "Please check the form",
        code: "invalid",
        field: issue?.path.join("."),
      };
    }
    console.error("[action] unexpected error", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

/** Record activity, refresh every trip page, and push a live update to other viewers. */
export async function afterChange(
  tripId: string,
  user: SessionUser,
  kind: string,
  summary: string,
  data?: Record<string, unknown>,
) {
  await db.insert(activities).values({
    tripId,
    actorId: user.id,
    actorName: user.name,
    kind,
    summary,
    data: data ?? null,
  });
  revalidatePath(`/t/${tripId}`, "layout");
  await publishTripChange(tripId, user.id, kind, summary);
}

export function conflict(what: string): never {
  throw new ActionError(
    `Someone else just changed this ${what}, so nothing was saved. Load their version, then make your change again.`,
    "conflict",
  );
}
