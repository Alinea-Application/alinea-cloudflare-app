import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";

export function getAuth(env: { DB: D1Database }) {
  const db = drizzle(env.DB, { schema });
  
  return betterAuth({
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
