import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { z } from "zod";
import { db } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

declare module "next-auth" {
  interface Session {
    user: { id: string; isGuest: boolean } & DefaultSession["user"];
  }
  interface User {
    isGuest?: boolean;
  }
}

const guestInput = z.object({ name: z.string().trim().min(1).max(40) });

/** Each guest sign-in creates a user row, so cap how many one network can make. */
const guestSignIns = createRateLimiter({ limit: 20, windowMs: 10 * 60_000 });

export class GuestRateLimited extends CredentialsSignin {
  code = "rate_limited";
}

export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  // JWT sessions so guest (credentials) and Google sign-in share one mechanism.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 60 },
  trustHost: true,
  pages: { signIn: "/signin" },
  providers: [
    ...(googleEnabled ? [Google] : []),
    Credentials({
      id: "guest",
      name: "Guest",
      credentials: { name: { label: "Your name", type: "text" } },
      async authorize(raw, request) {
        const parsed = guestInput.safeParse(raw);
        if (!parsed.success) return null;
        if (!guestSignIns.hit(clientIp(request.headers)).ok) throw new GuestRateLimited();
        const [user] = await db
          .insert(users)
          .values({ name: parsed.data.name, isGuest: true })
          .returning();
        return { id: user.id, name: user.name, isGuest: true };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.isGuest = user.isGuest ?? false;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.sub!;
      session.user.isGuest = Boolean(token.isGuest);
      return session;
    },
  },
});
