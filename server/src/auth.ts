import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";

export function getAuth(env: { DB: D1Database, BETTER_AUTH_URL?: string }) {
  const db = drizzle(env.DB, { schema });
  
  return betterAuth({
    // In production, this should ideally come from env vars
    secret: "super-secret-key-for-mvp-alinea-app-2024",
    baseURL: env.BETTER_AUTH_URL || "https://api.alinea.pataljunior.com",
    database: drizzleAdapter(db, {
      provider: "sqlite",
    }),
    emailAndPassword: {
      enabled: true,
    },
    // We can add custom fields like roles to the session payload
    user: {
      additionalFields: {
        role: {
          type: "string",
          defaultValue: "customer"
        }
      }
    },
    trustedOrigins: [
      "http://localhost:5173",
      "https://alinea-cloudflare-app-client.pages.dev",
      "https://alinea.pataljunior.com"
    ],
    advanced: {
      defaultCookieAttributes: {
        sameSite: "none",
        secure: true,
      }
    }
  });
}
