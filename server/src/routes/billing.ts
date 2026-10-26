import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, and } from "drizzle-orm";
import * as v from "valibot";
import { sendPaymentFailedEmail } from "../lib/email";

export const billingRouter = new Hono<{
  Bindings: {
    DB: D1Database;
    STRIPE_SECRET_KEY?: string;
    STRIPE_WEBHOOK_SECRET?: string;
    APP_URL?: string;
    CLIENT_URL?: string;
    EMAIL?: any;
    SEND_EMAIL?: any;
    CF_EMAIL_FROM?: string;
  };
}>();

const TIER_LIMITS: Record<string, number> = {
  free: 5,
  pro: 50,
  enterprise: 250,
};

const createCheckoutSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  targetTier: v.picklist(["free", "pro", "enterprise"]),
});

function getClientUrl(c: any): string {
  const origin = c.req.header("origin") || c.req.header("referer");
  if (origin && origin !== "null") {
    try {
      const u = new URL(origin);
      return u.origin;
    } catch {
      // ignore
    }
  }
  return c.env.APP_URL || c.env.CLIENT_URL || "http://localhost:5173";
}

// POST /api/billing/create-checkout-session
billingRouter.post("/create-checkout-session", async (c) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);

  const db = drizzle(c.env.DB, { schema });
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = v.safeParse(createCheckoutSchema, body);
  if (!parsed.success) {
    return c.json({ error: "Invalid request payload", issues: parsed.issues }, 400);
  }

  const { projectId, targetTier } = parsed.output;

  // Verify project membership
  const member = await db
    .select()
    .from(schema.projectMembers)
    .where(
      and(
        eq(schema.projectMembers.projectId, projectId),
        eq(schema.projectMembers.userId, session.user.id)
      )
    )
    .get();

  if (!member) return c.json({ error: "Forbidden: Not a member of this project" }, 403);

  const project = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .get();

  if (!project) return c.json({ error: "Project not found" }, 404);

  // If downgrading to free, or if STRIPE_SECRET_KEY is not configured (Dev Mode Simulation)
  const stripeSecretKey = c.env.STRIPE_SECRET_KEY;
  const isDevSimulation = !stripeSecretKey || targetTier === "free";

  if (isDevSimulation) {
    // Instant simulated test upgrade/downgrade (zero cost, dev sandbox)
    await db
      .update(schema.projects)
      .set({
        tier: targetTier,
        stripeSubscriptionId: targetTier === "free" ? null : `sub_mock_${Date.now()}`,
      })
      .where(eq(schema.projects.id, projectId));

    const limit = TIER_LIMITS[targetTier] ?? 5;
    return c.json({
      simulated: true,
      tier: targetTier,
      limit,
    });
  }

  // Live Stripe Checkout Session with Cards + MB WAY
  try {
    const clientOrigin = getClientUrl(c);
    const priceAmount = targetTier === "pro" ? 1900 : 7900; // in cents (€19 / €79)

    // Call Stripe REST API directly on Cloudflare Workers
    const params = new URLSearchParams();
    params.append("mode", "subscription");
    params.append("success_url", `${clientOrigin}/${project.slug}/settings?payment=success&tier=${targetTier}&session_id={CHECKOUT_SESSION_ID}`);
    params.append("cancel_url", `${clientOrigin}/${project.slug}/settings?payment=cancelled`);
    params.append("client_reference_id", `${projectId}:${targetTier}`);
    params.append("customer_email", session.user.email);

    // Payment methods for recurring subscriptions:
    // Cards natively support Visa, Mastercard, Apple Pay, Google Pay, and MB WAY virtual cards (MB Net)
    params.append("payment_method_types[0]", "card");

    params.append("line_items[0][price_data][currency]", "eur");
    params.append("line_items[0][price_data][product_data][name]", `Alinea ${targetTier.toUpperCase()} Plan`);
    params.append("line_items[0][price_data][product_data][description]", `${targetTier === 'pro' ? '50' : '250'} daily AI stories & weighted triage voting`);
    params.append("line_items[0][price_data][unit_amount]", priceAmount.toString());
    params.append("line_items[0][price_data][recurring][interval]", "month");
    params.append("line_items[0][quantity]", "1");

    const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const stripeData = (await stripeRes.json()) as any;
    if (!stripeRes.ok) {
      console.error("[Stripe Checkout Error]", stripeData);
      return c.json({ error: stripeData.error?.message || "Failed to create Stripe checkout session" }, 502);
    }

    return c.json({
      url: stripeData.url,
      tier: targetTier,
      limit: TIER_LIMITS[targetTier],
    });
  } catch (err: any) {
    console.error("[Stripe Exception]", err);
    return c.json({ error: err.message || "Stripe gateway error" }, 500);
  }
});

// POST /api/billing/create-portal-session
billingRouter.post("/create-portal-session", async (c) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);

  const { projectId } = await c.req.json().catch(() => ({}));
  if (!projectId) return c.json({ error: "projectId is required" }, 400);

  const db = drizzle(c.env.DB, { schema });
  const project = await db.select().from(schema.projects).where(eq(schema.projects.id, projectId)).get();
  if (!project) return c.json({ error: "Project not found" }, 404);

  const stripeSecretKey = c.env.STRIPE_SECRET_KEY;
  if (!stripeSecretKey || !project.stripeCustomerId) {
    return c.json({ url: `${getClientUrl(c)}/${project.slug}/settings` });
  }

  try {
    const params = new URLSearchParams();
    params.append("customer", project.stripeCustomerId);
    params.append("return_url", `${getClientUrl(c)}/${project.slug}/settings`);

    const stripeRes = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const portalData = (await stripeRes.json()) as any;
    if (!stripeRes.ok) {
      return c.json({ error: portalData.error?.message || "Failed to create billing portal session" }, 502);
    }

    return c.json({ url: portalData.url });
  } catch (err: any) {
    return c.json({ error: err.message || "Stripe Portal error" }, 500);
  }
});

// POST /api/billing/verify-session
billingRouter.post("/verify-session", async (c) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);

  const { sessionId, projectId } = await c.req.json().catch(() => ({}));
  if (!sessionId || !projectId) return c.json({ error: "Missing sessionId or projectId" }, 400);

  const stripeSecretKey = c.env.STRIPE_SECRET_KEY;
  if (!stripeSecretKey) return c.json({ error: "Stripe is not configured" }, 400);

  try {
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${stripeSecretKey}` },
    });

    const sessionData = (await res.json()) as any;
    if (!res.ok) {
      return c.json({ error: sessionData.error?.message || "Failed to retrieve session" }, 400);
    }

    if (sessionData.payment_status === "paid" || sessionData.status === "complete") {
      const clientRef = sessionData.client_reference_id as string;
      let targetTier = "pro";
      if (clientRef && clientRef.includes(":")) {
        const [refProjId, refTier] = clientRef.split(":");
        if (refProjId === projectId) {
          targetTier = refTier;
        }
      }

      const db = drizzle(c.env.DB, { schema });
      await db
        .update(schema.projects)
        .set({
          tier: targetTier,
          stripeCustomerId: sessionData.customer || null,
          stripeSubscriptionId: sessionData.subscription || null,
        })
        .where(eq(schema.projects.id, projectId));

      return c.json({ success: true, tier: targetTier, limit: TIER_LIMITS[targetTier] ?? 50 });
    }

    return c.json({ success: false, status: sessionData.status });
  } catch (err: any) {
    return c.json({ error: err.message || "Session verification failed" }, 500);
  }
});

async function verifyStripeSignature(rawBody: string, sigHeader: string, secret: string): Promise<boolean> {
  try {
    const parts = sigHeader.split(",");
    const tPart = parts.find((p) => p.trim().startsWith("t="));
    const v1Part = parts.find((p) => p.trim().startsWith("v1="));
    if (!tPart || !v1Part) return false;

    const timestamp = tPart.trim().split("=")[1];
    const signature = v1Part.trim().split("=")[1];

    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const data = enc.encode(`${timestamp}.${rawBody}`);
    const signed = await crypto.subtle.sign("HMAC", key, data);
    const hashHex = Array.from(new Uint8Array(signed))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    return hashHex === signature;
  } catch {
    return false;
  }
}

// POST /api/billing/webhook
billingRouter.post("/webhook", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const rawBody = await c.req.text();
  const sigHeader = c.req.header("stripe-signature");
  const webhookSecret = c.env.STRIPE_WEBHOOK_SECRET;

  if (webhookSecret && sigHeader) {
    // Support single key or comma-separated keys (e.g. for key rotation or multiple endpoints)
    const secrets = webhookSecret
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    let isValid = false;
    for (const secret of secrets) {
      if (await verifyStripeSignature(rawBody, sigHeader, secret)) {
        isValid = true;
        break;
      }
    }

    if (!isValid) {
      console.error("[Stripe Webhook] Invalid signature");
      return c.text("Invalid signature", 400);
    }
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return c.text("Invalid JSON", 400);
  }

  const eventType = event.type;
  const dataObject = event.data?.object;

  if (eventType === "checkout.session.completed") {
    const clientRef = dataObject?.client_reference_id as string;
    const customerId = dataObject?.customer as string;
    const subscriptionId = dataObject?.subscription as string;

    if (clientRef && clientRef.includes(":")) {
      const [projectId, targetTier] = clientRef.split(":");
      await db
        .update(schema.projects)
        .set({
          tier: targetTier,
          stripeCustomerId: customerId || null,
          stripeSubscriptionId: subscriptionId || null,
        })
        .where(eq(schema.projects.id, projectId));
    }
  } else if (eventType === "customer.subscription.deleted" || eventType === "invoice.payment_failed") {
    // Subscription canceled or recurring monthly payment failed -> revert to free
    const subscriptionId =
      eventType === "invoice.payment_failed" ? dataObject?.subscription : dataObject?.id;
    if (subscriptionId) {
      // Find the affected project before clearing
      const project = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.stripeSubscriptionId, subscriptionId))
        .get();

      await db
        .update(schema.projects)
        .set({
          tier: "free",
          stripeSubscriptionId: null,
        })
        .where(eq(schema.projects.stripeSubscriptionId, subscriptionId));

      // Send email alert to user on payment failure
      if (eventType === "invoice.payment_failed" && project) {
        let recipientEmail =
          dataObject?.customer_email || dataObject?.customer_details?.email;

        if (!recipientEmail) {
          // Look up project owner's email
          const ownerMember = await db
            .select({ email: schema.user.email })
            .from(schema.projectMembers)
            .innerJoin(schema.user, eq(schema.projectMembers.userId, schema.user.id))
            .where(
              and(
                eq(schema.projectMembers.projectId, project.id),
                eq(schema.projectMembers.role, "owner")
              )
            )
            .get();

          recipientEmail = ownerMember?.email;
        }

        if (recipientEmail) {
          const clientOrigin = getClientUrl(c);
          await sendPaymentFailedEmail({
            to: recipientEmail,
            workspaceName: project.name,
            billingLink: `${clientOrigin}/${project.slug}/settings`,
            env: c.env,
          });
        }
      }
    }
  } else if (eventType === "customer.subscription.updated") {
    const subscriptionId = dataObject?.id;
    const status = dataObject?.status;
    if (subscriptionId && (status === "unpaid" || status === "canceled" || status === "past_due")) {
      await db
        .update(schema.projects)
        .set({
          tier: "free",
          stripeSubscriptionId: null,
        })
        .where(eq(schema.projects.stripeSubscriptionId, subscriptionId));
    }
  }

  return c.json({ received: true });
});
