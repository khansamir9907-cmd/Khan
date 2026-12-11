import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Mail, ShieldCheck, Smartphone, X } from 'lucide-react';
import { db, handleFirestoreError, hashPin, OperationType } from '../firebase';
import { COPY, Lang } from '../i18n';
import { getOtpStatus, OtpChannel, requestOtp, verifyOtp } from '../otpClient';
import { AppSettings, FIELD_LIMITS, THEME_TOKENS, UserProfile } from '../types';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  firebaseUser: User;
  profile: UserProfile;
  settings: AppSettings;
  onPasswordUpdated: (newHash: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  open,
  onClose,
  lang,
  firebaseUser,
  profile,
  settings,
  onPasswordUpdated,
}) => {
  const t = COPY[lang];
  const theme = THEME_TOKENS[settings.accentTheme || 'amber'] || THEME_TOKENS.amber;

  const [channel, setChannel] = useState<OtpChannel>('email');
  const [smsConfigured, setSmsConfigured] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [maskedDest, setMaskedDest] = useState('');
  const [previewOtp, setPreviewOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    getOtpStatus()
      .then((status) => setSmsConfigured(status.smsConfigured))
      .catch(() => setSmsConfigured(false));
  }, [open]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (!open) return null;

  const handleSendOtp = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const res = await requestOtp(firebaseUser, 'password_change', channel, profile.phone);
      setOtpSent(true);
      setMaskedDest(res.maskedDestination);
      setPreviewOtp(res.previewOtp || '');
      setCooldown(30);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanCode = otpCode.trim();
    const cleanNew = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();

    if (!FIELD_LIMITS.OTP_REGEX.test(cleanCode)) {
      setErrorMsg(lang === 'bn' ? '৬-ডিজিটের সঠিক OTP লিখুন।' : 'Enter a valid 6-digit OTP.');
      return;
    }
    if (cleanNew.length < FIELD_LIMITS.PASSWORD_MIN || cleanNew.length > FIELD_LIMITS.PASSWORD_MAX) {
      setErrorMsg(
        lang === 'bn'
          ? `পাসওয়ার্ড কমপক্ষে ${FIELD_LIMITS.PASSWORD_MIN} থেকে ${FIELD_LIMITS.PASSWORD_MAX} অক্ষরের হতে হবে।`
          : `Password must be ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} characters.`
      );
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setErrorMsg(lang === 'bn' ? 'দুটি পাসওয়ার্ড একরকম হতে হবে।' : 'Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await verifyOtp(firebaseUser, 'password_change', cleanCode);
      const newHash = await hashPin(cleanNew, firebaseUser.uid);
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          pinHash: newHash,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
      onPasswordUpdated(newHash);
      setOtpCode('');
      setNewPassword('');
      setConfirmPassword('');
      setPreviewOtp('');
      setOtpSent(false);
      setSuccessMsg(
        lang === 'bn'
          ? 'OTP যাচাই করে আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে!'
          : 'Password updated successfully after OTP verification!'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111620] border border-white/15 rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className={`w-5 h-5 ${theme.text}`} />
            <h2 className="text-base font-bold text-white">{t.changePasswordTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-[#0A0D12] border border-white/10 text-xs text-slate-300 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{lang === 'bn' ? 'অ্যাকাউন্ট:' : 'Account:'}</span>
            <span className="font-mono text-white">{profile.email}</span>
          </div>
          {smsConfigured && (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setChannel('email')}
                className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                  channel === 'email'
                    ? `${theme.border} bg-white/5 text-white`
                    : 'border-white/10 text-slate-400'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Email OTP
              </button>
              <button
                type="button"
                onClick={() => setChannel('sms')}
                className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                  channel === 'sms'
                    ? `${theme.border} bg-white/5 text-white`
                    : 'border-white/10 text-slate-400'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                SMS OTP
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={busy || cooldown > 0}
            onClick={handleSendOtp}
            className={`w-full py-2 px-4 rounded-lg font-semibold text-xs transition-colors disabled:opacity-60 ${theme.btn}`}
          >
            {cooldown > 0
              ? lang === 'bn'
                ? `অপেক্ষা করুন (${cooldown}s)`
                : `Resend in ${cooldown}s`
              : otpSent
                ? t.resendOtpBtn
                : t.sendOtpBtn}
          </button>
        </div>

        {otpSent && (
          <div className="p-3 rounded-xl bg-[#0A0D12] border border-white/10 text-xs space-y-1">
            <div className="text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'bn'
                  ? `OTP পাঠানো হয়েছে: ${maskedDest}`
                  : `OTP issued for ${maskedDest}`}
              </span>
            </div>
            {previewOtp && (
              <div className="pt-1 text-amber-300 font-mono">
                Preview OTP: <span className="font-bold tracking-widest">{previewOtp}</span>
                <p className="font-sans text-[11px] text-slate-400 mt-0.5">
                  {lang === 'bn'
                    ? 'লাইভ ইমেইল/SMS পাঠাতে Secrets-এ RESEND_API_KEY, SMTP বা TWILIO সেট করুন।'
                    : 'Preview mode active. Add RESEND_API_KEY, SMTP, or TWILIO in Secrets for real email/SMS delivery.'}
                </p>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {t.otpCodeLabel}
            </label>
            <input
              type="text"
              inputMode="numeric"
              required
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className={`w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono tracking-[0.3em] text-white focus:outline-none ${theme.ring}`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {t.newPasswordLabel}
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                required
                maxLength={FIELD_LIMITS.PASSWORD_MAX}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className={`w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none ${theme.ring}`}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {t.confirmPasswordLabel}
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              maxLength={FIELD_LIMITS.PASSWORD_MAX}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className={`w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none ${theme.ring}`}
            />
          </div>

          <button
            type="submit"
            disabled={busy || !otpSent}
            className={`w-full py-2.5 px-4 rounded-xl font-semibold text-sm transition-colors disabled:opacity-50 ${theme.btn}`}
          >
            {busy ? (lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Verifying...') : t.updatePasswordOtpBtn}
          </button>
        </form>
      </div>
    </div>
  );
};
