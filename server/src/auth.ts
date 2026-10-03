import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";

export function getAuth(env: { 
  DB: D1Database; 
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  TRUSTED_ORIGINS: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}) {
  const db = drizzle(env.DB, { schema });
  
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    database: drizzleAdapter(db, {
      provider: "sqlite",
    }),
    emailAndPassword: {
      enabled: true,
    },
    socialProviders: {
      github: {
        clientId: env.GITHUB_CLIENT_ID as string,
        clientSecret: env.GITHUB_CLIENT_SECRET as string,
      },
      google: {
        clientId: env.GOOGLE_CLIENT_ID as string,
        clientSecret: env.GOOGLE_CLIENT_SECRET as string,
      }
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
      ...env.TRUSTED_ORIGINS.split(",").map(o => o.trim()).filter(Boolean)
    ],
    advanced: {
      defaultCookieAttributes: {
        sameSite: "none",
        secure: true,
      }
    }
  });
}
