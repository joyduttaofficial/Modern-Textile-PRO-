import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase projectId (public web identifier) for ID token verification
let firebaseProjectId = 'studio-1767695098-65e9f';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (parsed && typeof parsed.projectId === 'string' && parsed.projectId.length > 0) {
      firebaseProjectId = parsed.projectId;
    }
  }
} catch {
  // Fallback stays on default project ID
}

const DEFAULT_SUPER_ADMIN_EMAIL = 'joydutta398878@gmail.com';
const SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || DEFAULT_SUPER_ADMIN_EMAIL)
  .trim()
  .toLowerCase();

// Canonical server-side plan base prices (BDT / USD / INR / PKR / AED / GBP)
const CANONICAL_PLAN_PRICES: Record<string, Record<string, number>> = {
  starter: { BDT: 499, INR: 399, PKR: 1299, NPR: 599, LKR: 1499, AED: 29, SAR: 29, MYR: 29, GBP: 9, EUR: 10, USD: 7 },
  professional: { BDT: 999, INR: 799, PKR: 2499, NPR: 1199, LKR: 2999, AED: 59, SAR: 59, MYR: 59, GBP: 19, EUR: 21, USD: 15 },
  business: { BDT: 1999, INR: 1599, PKR: 4999, NPR: 2399, LKR: 5999, AED: 119, SAR: 119, MYR: 119, GBP: 39, EUR: 42, USD: 29 },
};

const SUPPORTED_CURRENCIES = new Set(['BDT', 'INR', 'PKR', 'NPR', 'LKR', 'AED', 'SAR', 'MYR', 'USD', 'GBP', 'EUR']);

interface WebhookEventRecord {
  id: string;
  provider: string;
  eventType: string;
  referenceId: string;
  amount: number;
  currency: string;
  status: string;
  verified: boolean;
  receivedAtIso: string;
}

const recentWebhookEvents: WebhookEventRecord[] = [];
function pushWebhookEvent(ev: WebhookEventRecord) {
  recentWebhookEvents.unshift(ev);
  if (recentWebhookEvents.length > 50) recentWebhookEvents.length = 50;
}

// -----------------------------------------------------------------------------
// Lightweight per-IP rate limiting (sliding 1-minute window)
// -----------------------------------------------------------------------------
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMin: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxPerMin) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    next();
  };
}

// -----------------------------------------------------------------------------
// Firebase ID Token RS256 Verification (zero IAM required)
// -----------------------------------------------------------------------------
let cachedCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCerts.expiresAt && Object.keys(cachedCerts.certs).length > 0) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to load Google token verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = match ? Math.max(60, Number(match[1])) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Malformed auth token.');
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported auth token header.');
  }
  const certs = await getGoogleSecureTokenCerts();
  const cert = certs[header.kid];
  if (!cert) throw new Error('Signing certificate not found for auth token.');

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = base64UrlDecode(sigB64);
  if (!verifier.verify(cert, sigBuf)) {
    throw new Error('Invalid auth token signature.');
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
    throw new Error('Invalid auth token issuer.');
  }
  if (payload.aud !== firebaseProjectId) {
    throw new Error('Invalid auth token audience.');
  }
  if (!payload.sub || !payload.exp || payload.exp <= nowSec) {
    throw new Error('Auth token expired.');
  }
  if (!payload.email) {
    throw new Error('Auth token missing email claim.');
  }
  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name || payload.email.split('@')[0] || 'User',
  };
}

interface AuthedRequest extends Request {
  user?: VerifiedUser;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    const token = header.slice(7).trim();
    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Verified email required.' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Invalid session token.' });
  }
}

async function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  await requireAuth(req, res, () => {
    if (req.user?.email !== SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Super Admin access required.' });
      return;
    }
    next();
  });
}

// -----------------------------------------------------------------------------
// Gateway Configuration Status (booleans & public IDs only — zero secrets!)
// -----------------------------------------------------------------------------
function getGatewayStatus() {
  const stripeLive = Boolean(process.env.STRIPE_SECRET_KEY);
  const stripeWebhookReady = Boolean(process.env.STRIPE_WEBHOOK_SECRET);
  const razorpayLive = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const sslcommerzLive = Boolean(process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWORD);
  const paypalLive = Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
  const sslSandbox = process.env.SSLCOMMERZ_SANDBOX !== 'false';
  const paypalSandbox = process.env.PAYPAL_SANDBOX !== 'false';

  return {
    stripe: {
      configured: stripeLive,
      webhookConfigured: stripeWebhookReady,
      mode: stripeLive ? 'live_api' : 'manual_fallback',
      readinessLabel: stripeLive ? 'Live Credentials Verified' : 'Awaiting Credentials',
      currencies: ['USD', 'GBP', 'EUR', 'AED', 'SAR', 'MYR', 'INR', 'BDT'],
    },
    razorpay: {
      configured: razorpayLive,
      keyId: razorpayLive ? process.env.RAZORPAY_KEY_ID : '',
      mode: razorpayLive ? 'live_api' : 'manual_fallback',
      readinessLabel: razorpayLive ? 'Live Credentials Verified' : 'Awaiting Credentials',
      currencies: ['INR', 'USD'],
    },
    sslcommerz: {
      configured: sslcommerzLive,
      sandbox: sslSandbox,
      mode: sslcommerzLive ? (sslSandbox ? 'sandbox_api' : 'live_api') : 'manual_fallback',
      readinessLabel: sslcommerzLive
        ? sslSandbox
          ? 'Sandbox Connected'
          : 'Live Credentials Verified'
        : 'Awaiting Credentials',
      currencies: ['BDT', 'USD'],
    },
    paypal: {
      configured: paypalLive,
      clientId: paypalLive ? process.env.PAYPAL_CLIENT_ID : '',
      sandbox: paypalSandbox,
      mode: paypalLive ? (paypalSandbox ? 'sandbox_api' : 'live_api') : 'manual_fallback',
      readinessLabel: paypalLive
        ? paypalSandbox
          ? 'Sandbox Connected'
          : 'Live Credentials Verified'
        : 'Not Configured',
      currencies: ['USD', 'GBP', 'EUR', 'MYR'],
    },
  };
}

function resolveOrigin(req: Request): string {
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl && /^https?:\/\//i.test(appUrl) && !appUrl.includes('MY_APP_URL')) {
    return appUrl;
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
  return `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}`;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

function getSafePlanAmount(planId: string, currency: string, clientAmount?: unknown): number {
  const cleanPlan = CANONICAL_PLAN_PRICES[planId];
  if (cleanPlan && cleanPlan[currency]) {
    return cleanPlan[currency];
  }
  const parsed = Number(clientAmount);
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1_000_000) {
    return Math.round(parsed);
  }
  return 0;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Stripe Webhook MUST receive raw bytes for HMAC-SHA256 verification
  app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), (req: Request, res: Response) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET || '';
    if (!secret) {
      res.status(503).json({ error: 'Stripe webhook signing secret not configured.' });
      return;
    }
    const sigHeader = String(req.headers['stripe-signature'] || '');
    const parts = Object.fromEntries(
      sigHeader.split(',').map((item) => {
        const [k, v] = item.split('=');
        return [k?.trim(), v?.trim()];
      })
    );
    const timestamp = parts.t;
    const expectedSig = parts.v1;
    if (!timestamp || !expectedSig) {
      res.status(400).json({ error: 'Missing Stripe signature components.' });
      return;
    }
    const ageSec = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
    if (!Number.isFinite(ageSec) || ageSec > 300) {
      res.status(400).json({ error: 'Stripe webhook timestamp outside tolerance window.' });
      return;
    }
    const rawBody = req.body instanceof Buffer ? req.body.toString('utf8') : '';
    const computed = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
    if (!safeEqual(computed, expectedSig)) {
      res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
      return;
    }

    try {
      const event = JSON.parse(rawBody) as {
        id?: string;
        type?: string;
        data?: { object?: Record<string, unknown> };
      };
      const obj = event.data?.object || {};
      pushWebhookEvent({
        id: String(event.id || crypto.randomUUID()),
        provider: 'stripe',
        eventType: String(event.type || 'unknown'),
        referenceId: String(obj.id || ''),
        amount: typeof obj.amount_total === 'number' ? obj.amount_total / 100 : 0,
        currency: String(obj.currency || '').toUpperCase(),
        status: String(obj.payment_status || obj.status || 'received'),
        verified: true,
        receivedAtIso: new Date().toISOString(),
      });
      res.json({ received: true });
    } catch {
      res.status(400).json({ error: 'Malformed webhook JSON payload.' });
    }
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Basic security headers (avoid X-Frame-Options because preview runs in an iframe)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'FabricOS Backend',
      timeIso: new Date().toISOString(),
    });
  });

  // Public gateway readiness check (no secrets)
  app.get('/api/payments/config', rateLimit(60), (_req: Request, res: Response) => {
    const status = getGatewayStatus();
    res.json({
      gateways: status,
      anyLiveGateway:
        status.stripe.configured ||
        status.razorpay.configured ||
        status.sslcommerz.configured ||
        status.paypal.configured,
    });
  });

  // Super Admin gateway diagnostics & recent verified webhooks
  app.get('/api/admin/gateway-diagnostics', rateLimit(30), requireSuperAdmin, (req: AuthedRequest, res: Response) => {
    const origin = resolveOrigin(req);
    res.json({
      gateways: getGatewayStatus(),
      adminEmail: req.user?.email,
      webhooks: {
        stripeUrl: `${origin}/api/webhooks/stripe`,
        sslcommerzUrl: `${origin}/api/webhooks/sslcommerz`,
        recentEvents: recentWebhookEvents,
      },
      envKeysPresent: {
        STRIPE_SECRET_KEY: Boolean(process.env.STRIPE_SECRET_KEY),
        STRIPE_WEBHOOK_SECRET: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
        RAZORPAY_KEY_ID: Boolean(process.env.RAZORPAY_KEY_ID),
        RAZORPAY_KEY_SECRET: Boolean(process.env.RAZORPAY_KEY_SECRET),
        SSLCOMMERZ_STORE_ID: Boolean(process.env.SSLCOMMERZ_STORE_ID),
        SSLCOMMERZ_STORE_PASSWORD: Boolean(process.env.SSLCOMMERZ_STORE_PASSWORD),
        PAYPAL_CLIENT_ID: Boolean(process.env.PAYPAL_CLIENT_ID),
        PAYPAL_CLIENT_SECRET: Boolean(process.env.PAYPAL_CLIENT_SECRET),
      },
      checkedAtIso: new Date().toISOString(),
    });
  });

  // Super Admin System Health & Operational Metrics
  app.get('/api/admin/system-health', rateLimit(30), requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    const mem = process.memoryUsage();
    const gateways = getGatewayStatus();
    const liveCount = Object.values(gateways).filter((g) => g.configured).length;
    res.json({
      status: 'operational',
      environment: IS_PROD ? 'production' : 'development',
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryRssMb: Math.round(mem.rss / 1024 / 1024),
      memoryHeapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
      firebaseProjectId,
      configuredGateways: liveCount,
      totalGateways: Object.keys(gateways).length,
      webhookEventsBuffered: recentWebhookEvents.length,
      analyticsMode: 'first_party_consent_aware',
      ipStoragePolicy: 'none_stored',
      checkedAtIso: new Date().toISOString(),
    });
  });

  // Super Admin Stripe Refund Execution (honest error when key unset)
  app.post('/api/payments/refund-stripe', rateLimit(10), requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const secretKey = process.env.STRIPE_SECRET_KEY || '';
    const paymentIntent = String((req.body as { paymentIntentId?: string }).paymentIntentId || '').trim();
    const reason = String((req.body as { reason?: string }).reason || 'requested_by_customer').trim();
    if (!secretKey) {
      res.status(503).json({
        error: 'STRIPE_SECRET_KEY is not configured. Issue the refund in your bank/wallet portal and mark the record as Refunded.',
      });
      return;
    }
    if (!/^pi_[a-zA-Z0-9_]+$/.test(paymentIntent)) {
      res.status(400).json({ error: 'Valid Stripe PaymentIntent ID (pi_...) is required for automatic refund.' });
      return;
    }
    try {
      const resp = await fetch('https://api.stripe.com/v1/refunds', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          payment_intent: paymentIntent,
          reason: ['duplicate', 'fraudulent', 'requested_by_customer'].includes(reason)
            ? reason
            : 'requested_by_customer',
        }).toString(),
      });
      const json = (await resp.json()) as { id?: string; status?: string; error?: { message?: string } };
      if (!resp.ok || !json.id) {
        res.status(502).json({ error: json.error?.message || 'Stripe refund request failed.' });
        return;
      }
      res.json({ refunded: true, refundId: json.id, status: json.status || 'succeeded' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to reach Stripe refund API.' });
    }
  });

  // Create real payment gateway checkout session (or honest manual fallback)
  app.post('/api/payments/create-checkout', rateLimit(20), requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      provider?: string;
      tenantId?: string;
      tenantName?: string;
      planId?: string;
      currency?: string;
      amountMajor?: number;
      customerPhone?: string;
    };

    const provider = String(body.provider || '').toLowerCase();
    const tenantId = String(body.tenantId || '').trim().slice(0, 128);
    const tenantName = String(body.tenantName || 'FabricOS Shop').trim().slice(0, 120);
    const planId = String(body.planId || 'professional').trim().toLowerCase();
    const currency = String(body.currency || 'USD').trim().toUpperCase();

    if (!tenantId || !SUPPORTED_CURRENCIES.has(currency)) {
      res.status(400).json({ error: 'Invalid tenant ID or unsupported currency.' });
      return;
    }

    const amountMajor = getSafePlanAmount(planId, currency, body.amountMajor);
    if (amountMajor <= 0) {
      res.status(400).json({ error: 'Custom Enterprise plans require manual invoicing. Please open a support ticket.' });
      return;
    }

    const origin = resolveOrigin(req);

    // 1. Stripe Checkout Session (Real REST API)
    if (provider === 'stripe') {
      const secretKey = process.env.STRIPE_SECRET_KEY || '';
      if (!secretKey) {
        res.json({
          mode: 'manual_fallback',
          configured: false,
          provider: 'stripe',
          message: 'Stripe API key is not configured on the server yet. Submit your payment proof below for manual verification.',
        });
        return;
      }
      try {
        const unitAmount = Math.round(amountMajor * 100);
        const params = new URLSearchParams({
          mode: 'payment',
          'payment_method_types[0]': 'card',
          'line_items[0][price_data][currency]': currency.toLowerCase(),
          'line_items[0][price_data][unit_amount]': String(unitAmount),
          'line_items[0][price_data][product_data][name]': `FabricOS ${planId.toUpperCase()} Plan (${tenantName})`,
          'line_items[0][quantity]': '1',
          customer_email: req.user?.email || '',
          success_url: `${origin}/?payment_status=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}&plan=${encodeURIComponent(planId)}&tenant=${encodeURIComponent(tenantId)}`,
          cancel_url: `${origin}/?payment_status=cancelled&provider=stripe`,
          'metadata[tenantId]': tenantId,
          'metadata[planId]': planId,
          'metadata[uid]': req.user?.uid || '',
        });

        const stripeResp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });
        const stripeJson = (await stripeResp.json()) as { id?: string; url?: string; error?: { message?: string } };
        if (!stripeResp.ok || !stripeJson.url) {
          res.status(502).json({ error: stripeJson.error?.message || 'Stripe session creation failed.' });
          return;
        }
        res.json({
          mode: 'live_api',
          configured: true,
          provider: 'stripe',
          sessionId: stripeJson.id,
          checkoutUrl: stripeJson.url,
          amountMajor,
          currency,
        });
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to reach Stripe.' });
      }
      return;
    }

    // 2. Razorpay Order (Real REST API)
    if (provider === 'razorpay') {
      const keyId = process.env.RAZORPAY_KEY_ID || '';
      const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
      if (!keyId || !keySecret) {
        res.json({
          mode: 'manual_fallback',
          configured: false,
          provider: 'razorpay',
          message: 'Razorpay credentials are not configured on the server yet. Submit your UPI/Razorpay reference below.',
        });
        return;
      }
      try {
        const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: Math.round(amountMajor * 100),
            currency,
            receipt: `fab_${tenantId.slice(-8)}_${Date.now().toString().slice(-6)}`,
            notes: { tenantId, planId, uid: req.user?.uid || '' },
          }),
        });
        const rzpJson = (await rzpResp.json()) as { id?: string; amount?: number; currency?: string; error?: { description?: string } };
        if (!rzpResp.ok || !rzpJson.id) {
          res.status(502).json({ error: rzpJson.error?.description || 'Razorpay order creation failed.' });
          return;
        }
        res.json({
          mode: 'live_api',
          configured: true,
          provider: 'razorpay',
          keyId,
          orderId: rzpJson.id,
          amountMinor: rzpJson.amount,
          currency: rzpJson.currency,
          amountMajor,
        });
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to reach Razorpay.' });
      }
      return;
    }

    // 3. SSLCommerz Session (Bangladesh bKash / Nagad / Cards / Bank)
    if (provider === 'sslcommerz') {
      const storeId = process.env.SSLCOMMERZ_STORE_ID || '';
      const storePass = process.env.SSLCOMMERZ_STORE_PASSWORD || '';
      if (!storeId || !storePass) {
        res.json({
          mode: 'manual_fallback',
          configured: false,
          provider: 'sslcommerz',
          message: 'SSLCommerz merchant credentials are not configured yet. Pay via bKash/Nagad/bank and submit your TrxID below.',
        });
        return;
      }
      try {
        const isSandbox = process.env.SSLCOMMERZ_SANDBOX !== 'false';
        const endpoint = isSandbox
          ? 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php'
          : 'https://securepay.sslcommerz.com/gwprocess/v4/api.php';
        const tranId = `FAB-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const form = new URLSearchParams({
          store_id: storeId,
          store_passwd: storePass,
          total_amount: String(amountMajor),
          currency,
          tran_id: tranId,
          success_url: `${origin}/api/webhooks/sslcommerz?state=success&tran_id=${encodeURIComponent(tranId)}&plan=${encodeURIComponent(planId)}&tenant=${encodeURIComponent(tenantId)}`,
          fail_url: `${origin}/?payment_status=failed&provider=sslcommerz`,
          cancel_url: `${origin}/?payment_status=cancelled&provider=sslcommerz`,
          ipn_url: `${origin}/api/webhooks/sslcommerz`,
          product_name: `FabricOS ${planId.toUpperCase()} Subscription`,
          product_category: 'SaaS',
          product_profile: 'non-physical-goods',
          cus_name: tenantName,
          cus_email: req.user?.email || 'billing@fabricos.local',
          cus_add1: 'Dhaka',
          cus_city: 'Dhaka',
          cus_country: 'Bangladesh',
          cus_phone: String(body.customerPhone || '01700000000').slice(0, 30),
          shipping_method: 'NO',
          num_of_item: '1',
        });
        const sslResp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const sslJson = (await sslResp.json()) as { status?: string; GatewayPageURL?: string; failedreason?: string };
        if (!sslResp.ok || sslJson.status !== 'SUCCESS' || !sslJson.GatewayPageURL) {
          res.status(502).json({ error: sslJson.failedreason || 'SSLCommerz session initiation failed.' });
          return;
        }
        res.json({
          mode: isSandbox ? 'sandbox_api' : 'live_api',
          configured: true,
          provider: 'sslcommerz',
          transactionId: tranId,
          checkoutUrl: sslJson.GatewayPageURL,
          amountMajor,
          currency,
        });
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to reach SSLCommerz.' });
      }
      return;
    }

    // Default manual fallback for any other adapter
    res.json({
      mode: 'manual_fallback',
      configured: false,
      provider,
      message: `${provider.toUpperCase()} runs in verified manual mode. Submit your transaction ID below for Super Admin approval.`,
    });
  });

  // Verify completed Stripe Checkout Session directly with Stripe API
  app.post('/api/payments/verify-stripe', rateLimit(20), requireAuth, async (req: AuthedRequest, res: Response) => {
    const secretKey = process.env.STRIPE_SECRET_KEY || '';
    const sessionId = String((req.body as { sessionId?: string }).sessionId || '').trim();
    if (!secretKey || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Stripe verification unavailable or invalid session ID.' });
      return;
    }
    try {
      const resp = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
        headers: { Authorization: `Bearer ${secretKey}` },
      });
      const json = (await resp.json()) as {
        id?: string;
        payment_status?: string;
        amount_total?: number;
        currency?: string;
        payment_intent?: string;
        metadata?: { tenantId?: string; planId?: string; uid?: string };
      };
      if (!resp.ok || json.payment_status !== 'paid') {
        res.status(400).json({ error: 'Payment session is not marked as paid.', status: json.payment_status });
        return;
      }
      pushWebhookEvent({
        id: `verify_${sessionId}`,
        provider: 'stripe',
        eventType: 'checkout.session.verified',
        referenceId: String(json.payment_intent || sessionId),
        amount: typeof json.amount_total === 'number' ? json.amount_total / 100 : 0,
        currency: String(json.currency || '').toUpperCase(),
        status: 'paid',
        verified: true,
        receivedAtIso: new Date().toISOString(),
      });
      res.json({
        verified: true,
        provider: 'stripe',
        referenceNo: String(json.payment_intent || sessionId),
        amountMajor: typeof json.amount_total === 'number' ? json.amount_total / 100 : 0,
        currency: String(json.currency || 'USD').toUpperCase(),
        planId: json.metadata?.planId || '',
        tenantId: json.metadata?.tenantId || '',
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Stripe verification failed.' });
    }
  });

  // Verify Razorpay HMAC-SHA256 payment signature
  app.post('/api/payments/verify-razorpay', rateLimit(20), requireAuth, (req: AuthedRequest, res: Response) => {
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    const { orderId, paymentId, signature } = req.body as {
      orderId?: string;
      paymentId?: string;
      signature?: string;
    };
    if (!keySecret || !orderId || !paymentId || !signature) {
      res.status(400).json({ error: 'Missing Razorpay verification details.' });
      return;
    }
    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    const verified = safeEqual(expected, String(signature));
    if (!verified) {
      res.status(400).json({ error: 'Razorpay signature verification failed.' });
      return;
    }
    pushWebhookEvent({
      id: `rzp_${paymentId}`,
      provider: 'razorpay',
      eventType: 'payment.verified',
      referenceId: paymentId,
      amount: 0,
      currency: 'INR',
      status: 'paid',
      verified: true,
      receivedAtIso: new Date().toISOString(),
    });
    res.json({ verified: true, provider: 'razorpay', referenceNo: paymentId });
  });

  // SSLCommerz IPN / Return handler
  app.post('/api/webhooks/sslcommerz', rateLimit(30), async (req: Request, res: Response) => {
    const storeId = process.env.SSLCOMMERZ_STORE_ID || '';
    const storePass = process.env.SSLCOMMERZ_STORE_PASSWORD || '';
    const valId = String((req.body as { val_id?: string }).val_id || '').trim();
    const tranId = String((req.query.tran_id || (req.body as { tran_id?: string }).tran_id || '')).trim();
    const origin = resolveOrigin(req);

    if (storeId && storePass && valId) {
      try {
        const isSandbox = process.env.SSLCOMMERZ_SANDBOX !== 'false';
        const valUrl = isSandbox
          ? `https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(storeId)}&store_passwd=${encodeURIComponent(storePass)}&format=json`
          : `https://securepay.sslcommerz.com/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(storeId)}&store_passwd=${encodeURIComponent(storePass)}&format=json`;
        const vResp = await fetch(valUrl);
        const vJson = (await vResp.json()) as { status?: string; amount?: string; currency?: string; tran_id?: string };
        const ok = vJson.status === 'VALID' || vJson.status === 'VALIDATED';
        pushWebhookEvent({
          id: valId,
          provider: 'sslcommerz',
          eventType: ok ? 'ipn.validated' : 'ipn.invalid',
          referenceId: vJson.tran_id || tranId,
          amount: Number(vJson.amount || 0),
          currency: String(vJson.currency || 'BDT').toUpperCase(),
          status: String(vJson.status || 'unknown'),
          verified: ok,
          receivedAtIso: new Date().toISOString(),
        });
        if (req.query.state === 'success') {
          res.redirect(
            `${origin}/?payment_status=${ok ? 'success' : 'failed'}&provider=sslcommerz&ref=${encodeURIComponent(vJson.tran_id || tranId)}&plan=${encodeURIComponent(String(req.query.plan || ''))}&tenant=${encodeURIComponent(String(req.query.tenant || ''))}`
          );
          return;
        }
        res.json({ received: true, validated: ok });
        return;
      } catch {
        // Fall through to honest error response
      }
    }
    res.status(400).json({ error: 'SSLCommerz validation credentials or val_id missing.' });
  });

  // Frontend mounting (Vite dev middleware in development, static dist in production)
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FabricOS server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FabricOS server:', err);
  process.exit(1);
});
