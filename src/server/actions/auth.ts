"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { GuestRateLimited, signIn, signOut } from "@/auth";

/** Only allow redirects back into this app. */
function safeRedirect(value: FormDataEntryValue | null) {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/trips";
}

export async function signInWithGoogle(formData: FormData) {
  await signIn("google", { redirectTo: safeRedirect(formData.get("callbackUrl")) });
}

export async function signInAsGuest(_prev: { error: string | null }, formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const redirectTo = safeRedirect(formData.get("callbackUrl"));
  if (!name) return { error: "Enter your name so friends know who you are" };
  if (name.length > 40) return { error: "That name is a bit long (40 characters max)" };
  try {
    await signIn("guest", { name, redirectTo });
  } catch (error) {
    if (error instanceof GuestRateLimited) {
      return { error: "Too many sign-ins from your network. Please try again in a few minutes." };
    }
    if (error instanceof AuthError) return { error: "Couldn't sign you in. Please try again." };
    throw error; // redirect
  }
  return { error: null };
}

export async function signOutAction() {
  await signOut({ redirect: false });
  redirect("/");
}

/** One click from the landing page: sign in as a guest ("Aman") and go to the demo trip. */
export async function startDemo() {
  await signIn("guest", { name: "Aman", redirectTo: "/demo" });
}
