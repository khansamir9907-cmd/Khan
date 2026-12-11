import { User } from 'firebase/auth';

export type OtpPurpose = 'login' | 'password_reset' | 'password_change';
export type OtpChannel = 'email' | 'sms';

export interface OtpStatusResponse {
  emailConfigured: boolean;
  smsConfigured: boolean;
  previewMode: boolean;
}

export interface RequestOtpResponse {
  ok: boolean;
  deliveryMode: 'email' | 'sms' | 'preview';
  maskedDestination: string;
  expiresInSec: number;
  previewOtp?: string;
}

export interface VerifyOtpResponse {
  verified: boolean;
  purpose: OtpPurpose;
  verifiedAt: number;
}

export async function getOtpStatus(): Promise<OtpStatusResponse> {
  const res = await fetch('/api/otp/status');
  if (!res.ok) {
    return { emailConfigured: false, smsConfigured: false, previewMode: true };
  }
  return (await res.json()) as OtpStatusResponse;
}

export async function requestOtp(
  user: User,
  purpose: OtpPurpose,
  channel: OtpChannel = 'email',
  phone?: string
): Promise<RequestOtpResponse> {
  const token = await user.getIdToken();
  const res = await fetch('/api/otp/request', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ purpose, channel, phone }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<RequestOtpResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not send OTP.');
  }
  return data as RequestOtpResponse;
}

export async function verifyOtp(
  user: User,
  purpose: OtpPurpose,
  code: string
): Promise<VerifyOtpResponse> {
  const token = await user.getIdToken();
  const res = await fetch('/api/otp/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ purpose, code }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<VerifyOtpResponse> & {
    error?: string;
  };
  if (!res.ok || !data.verified) {
    throw new Error(data.error || 'OTP verification failed.');
  }
  return data as VerifyOtpResponse;
}
