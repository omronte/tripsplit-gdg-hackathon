"use server";

import { revalidatePath } from "next/cache";
import { createDemoTrip, findDemoTrip } from "@/server/demo";
import { getSessionUser } from "@/server/session";
import { run } from "./util";

/** Open the visitor's demo trip, creating it the first time (or fresh on request). */
export async function openDemoTrip(input: { fresh?: boolean } = {}) {
  return run(async () => {
    const user = await getSessionUser();
    if (!user) return { tripId: null };
    const existing = input.fresh ? null : await findDemoTrip(user.id);
    const tripId = existing ?? (await createDemoTrip(user));
    revalidatePath("/trips");
    return { tripId };
  });
}
