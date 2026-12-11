import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

type OtpPurpose = 'login' | 'password_reset' | 'password_change';
type OtpChannel = 'email' | 'sms';

interface OtpRecord {
  otpHash: string;
  expiresAt: number;
  lastSentAt: number;
  windowStartAt: number;
  windowCount: number;
  attempts: number;
  channel: OtpChannel;
  destination: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const otpSigningSecret =
  process.env.OTP_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const otpStore = new Map<string, OtpRecord>();

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 6;
const MAX_VERIFY_ATTEMPTS = 5;

const ALLOWED_PURPOSES = new Set<OtpPurpose>(['login', 'password_reset', 'password_change']);

function hashOtp(uid: string, purpose: OtpPurpose, code: string): string {
  return crypto
    .createHmac('sha256', otpSigningSecret)
    .update(`${uid}:${purpose}:${code}`)
    .digest('hex');
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `******${digits.slice(-4)}`;
}

function normalizeE164(phone: string): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) {
    return trimmed.startsWith('+') ? `+${digits}` : `+${digits}`;
  }
  return null;
}

function hasResendConfig(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function hasSmtpConfig(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

function hasTwilioConfig(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim()
  );
}

async function sendEmailOtp(toEmail: string, code: string, purpose: OtpPurpose): Promise<void> {
  const actionLabel =
    purpose === 'login'
      ? 'Player Arena Login'
      : purpose === 'password_reset'
        ? 'Password Reset'
        : 'Password Change';

  const subject = `Khan Tournament OTP: ${code} (${actionLabel})`;
  const textBody = `Your Khan Tournament 6-digit verification OTP for ${actionLabel} is ${code}. It expires in 5 minutes. Do not share this code with anyone.`;
  const htmlBody = `
    <div style="font-family: sans-serif; background: #0A0D12; color: #F3F4F6; padding: 24px; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; color: #F59E0B;">Khan Tournament Verification</h2>
      <p style="margin: 0 0 16px; color: #CBD5E1;">Use the 6-digit OTP below to complete your ${actionLabel}:</p>
      <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; font-family: monospace; color: #FFFFFF; background: #111620; padding: 14px 20px; border-radius: 8px; display: inline-block; border: 1px solid #334155;">
        ${code}
      </div>
      <p style="margin: 16px 0 0; font-size: 12px; color: #94A3B8;">Valid for 5 minutes. Never share this OTP with anyone.</p>
    </div>
  `;

  if (hasResendConfig()) {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const from = process.env.RESEND_FROM?.trim() || 'Khan Tournament <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend email delivery failed (${res.status}): ${errText}`);
    }
    return;
  }

  if (hasSmtpConfig()) {
    const port = Number(process.env.SMTP_PORT) || 587;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim(),
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return;
  }

  throw new Error('No email provider configured.');
}

async function sendSmsOtp(toPhone: string, code: string, purpose: OtpPurpose): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const token = process.env.TWILIO_AUTH_TOKEN!.trim();
  const from = process.env.TWILIO_FROM_NUMBER!.trim();
  const normalizedTo = normalizeE164(toPhone);
  if (!normalizedTo) {
    throw new Error('Invalid phone number for SMS delivery.');
  }

  const label = purpose === 'login' ? 'login' : 'password change';
  const bodyParams = new URLSearchParams({
    To: normalizedTo,
    From: from,
    Body: `Khan Tournament OTP for ${label}: ${code}. Valid for 5 minutes.`,
  });

  const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyParams.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Twilio SMS delivery failed (${res.status}): ${errText}`);
  }
}

interface VerifiedCaller {
  uid: string;
  email: string;
}

async function verifyFirebaseCaller(req: express.Request): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) return null;

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.uid || !decoded.email || decoded.email_verified !== true) {
      return null;
    }
    return { uid: decoded.uid, email: decoded.email };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/otp/status', (_req, res) => {
    const emailConfigured = hasResendConfig() || hasSmtpConfig();
    const smsConfigured = hasTwilioConfig();
    const isProduction = process.env.NODE_ENV === 'production';
    res.json({
      emailConfigured,
      smsConfigured,
      previewMode: !emailConfigured && !smsConfigured && !isProduction,
    });
  });

  app.post('/api/otp/request', async (req, res) => {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Verified Google sign-in is required before requesting an OTP.' });
      return;
    }

    const rawPurpose = req.body?.purpose;
    const rawChannel = req.body?.channel;
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';

    if (typeof rawPurpose !== 'string' || !ALLOWED_PURPOSES.has(rawPurpose as OtpPurpose)) {
      res.status(400).json({ error: 'Invalid OTP purpose.' });
      return;
    }
    const purpose = rawPurpose as OtpPurpose;
    const requestedChannel: OtpChannel = rawChannel === 'sms' ? 'sms' : 'email';

    const now = Date.now();
    const key = `${caller.uid}:${purpose}`;
    const existing = otpStore.get(key);

    if (existing) {
      const cooldownLeft = Math.ceil((existing.lastSentAt + RESEND_COOLDOWN_MS - now) / 1000);
      if (cooldownLeft > 0) {
        res.status(429).json({
          error: `Please wait ${cooldownLeft}s before requesting another OTP.`,
          retryAfterSec: cooldownLeft,
        });
        return;
      }

      if (now - existing.windowStartAt < RATE_WINDOW_MS && existing.windowCount >= MAX_SENDS_PER_WINDOW) {
        res.status(429).json({
          error: 'Too many OTP requests. Please wait 15 minutes and try again.',
        });
        return;
      }
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashOtp(caller.uid, purpose, otpCode);
    const windowStartAt =
      existing && now - existing.windowStartAt < RATE_WINDOW_MS ? existing.windowStartAt : now;
    const windowCount =
      existing && now - existing.windowStartAt < RATE_WINDOW_MS ? existing.windowCount + 1 : 1;

    const smsReady = requestedChannel === 'sms' && hasTwilioConfig() && Boolean(normalizeE164(rawPhone));
    const emailReady = hasResendConfig() || hasSmtpConfig();

    let deliveryMode: 'sms' | 'email' | 'preview' = 'preview';
    let maskedDestination = maskEmail(caller.email);

    try {
      if (smsReady) {
        await sendSmsOtp(rawPhone, otpCode, purpose);
        deliveryMode = 'sms';
        maskedDestination = maskPhone(rawPhone);
      } else if (emailReady) {
        await sendEmailOtp(caller.email, otpCode, purpose);
        deliveryMode = 'email';
        maskedDestination = maskEmail(caller.email);
      } else if (process.env.NODE_ENV === 'production') {
        res.status(503).json({
          error:
            'OTP delivery is not configured yet. Set RESEND_API_KEY, SMTP credentials, or Twilio credentials.',
        });
        return;
      } else {
        deliveryMode = 'preview';
        maskedDestination = rawPhone ? `${maskEmail(caller.email)} / ${maskPhone(rawPhone)}` : maskEmail(caller.email);
      }
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to deliver OTP.',
      });
      return;
    }

    otpStore.set(key, {
      otpHash,
      expiresAt: now + OTP_TTL_MS,
      lastSentAt: now,
      windowStartAt,
      windowCount,
      attempts: 0,
      channel: smsReady ? 'sms' : 'email',
      destination: maskedDestination,
    });

    const payload: {
      ok: boolean;
      deliveryMode: 'sms' | 'email' | 'preview';
      maskedDestination: string;
      expiresInSec: number;
      previewOtp?: string;
    } = {
      ok: true,
      deliveryMode,
      maskedDestination,
      expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    };

    if (deliveryMode === 'preview') {
      payload.previewOtp = otpCode;
    }

    res.json(payload);
  });

  app.post('/api/otp/verify', async (req, res) => {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Verified Google sign-in is required.' });
      return;
    }

    const rawPurpose = req.body?.purpose;
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (typeof rawPurpose !== 'string' || !ALLOWED_PURPOSES.has(rawPurpose as OtpPurpose)) {
      res.status(400).json({ error: 'Invalid OTP purpose.' });
      return;
    }
    if (!/^[0-9]{6}$/.test(rawCode)) {
      res.status(400).json({ error: 'Enter a valid 6-digit numeric OTP.' });
      return;
    }

    const purpose = rawPurpose as OtpPurpose;
    const key = `${caller.uid}:${purpose}`;
    const record = otpStore.get(key);

    if (!record) {
      res.status(400).json({ error: 'No active OTP found. Please request a new OTP.' });
      return;
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(key);
      res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
      return;
    }

    const expectedBuf = Buffer.from(record.otpHash, 'hex');
    const actualBuf = Buffer.from(hashOtp(caller.uid, purpose, rawCode), 'hex');

    const matches =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!matches) {
      record.attempts += 1;
      if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
        otpStore.delete(key);
        res.status(429).json({ error: 'Too many invalid OTP attempts. Please request a new OTP.' });
        return;
      }
      res.status(400).json({
        error: `Incorrect OTP. ${MAX_VERIFY_ATTEMPTS - record.attempts} attempts remaining.`,
      });
      return;
    }

    // Single-use consumption
    otpStore.delete(key);
    res.json({
      verified: true,
      purpose,
      verifiedAt: Date.now(),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Khan Tournament server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
