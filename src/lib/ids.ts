import { customAlphabet } from "nanoid";

/** Join codes avoid look-alike characters (0/O, 1/I/L). */
export const newJoinCode = customAlphabet("ABCDEFGHJKMNPQRSTUVWXYZ23456789", 6);

export function normaliseJoinCode(input: string) {
  return input.replace(/[^a-z0-9]/gi, "").toUpperCase();
}
