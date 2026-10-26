import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, and } from "drizzle-orm";
import * as v from "valibot";

export const billingRouter = new Hono<{
  Bindings: {
    DB: D1Database;
    STRIPE_SECRET_KEY?: string;
    STRIPE_WEBHOOK_SECRET?: string;
    APP_URL?: string;
    CLIENT_URL?: string;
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
    params.append("success_url", `${clientOrigin}/${project.slug}/settings?payment=success&tier=${targetTier}`);
    params.append("cancel_url", `${clientOrigin}/${project.slug}/settings?payment=cancelled`);
    params.append("client_reference_id", `${projectId}:${targetTier}`);
    params.append("customer_email", session.user.email);

    // Support both Credit Cards and Portuguese MB WAY
    params.append("payment_method_types[0]", "card");
    params.append("payment_method_types[1]", "mbway");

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

// POST /api/billing/webhook
billingRouter.post("/webhook", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  let event: any;

  try {
    event = await c.req.json();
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
  } else if (eventType === "customer.subscription.deleted") {
    const subscriptionId = dataObject?.id;
    if (subscriptionId) {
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
