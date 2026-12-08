import { ZodError, type ZodType } from "zod";

export async function readJson<T>(request: Request, schema: ZodType<T>) {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return { data: null, response: Response.json({ error: "Send valid JSON." }, { status: 400 }) };
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      data: null,
      response: Response.json(
        { error: parsed.error.issues[0]?.message ?? "Check the submitted fields." },
        { status: 400 },
      ),
    };
  }
  return { data: parsed.data, response: null };
}

export function failed(error: unknown) {
  if (error instanceof ZodError) {
    return Response.json(
      { error: error.issues[0]?.message ?? "Check the submitted fields." },
      { status: 400 },
    );
  }
  if (
    error instanceof Error &&
    error.message === "DATABASE_URL is required to use persistent trip data."
  ) {
    return Response.json({ error: error.message }, { status: 503 });
  }
  console.error(
    "TripSplit API request failed.",
    error instanceof Error ? error.name : "Unknown error",
  );
  return Response.json(
    { error: "The request could not be completed. Please try again." },
    { status: 500 },
  );
}

export function unauthenticated() {
  return Response.json({ error: "Start a guest session before continuing." }, { status: 401 });
}
