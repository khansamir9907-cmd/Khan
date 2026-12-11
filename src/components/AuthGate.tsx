import React, { useEffect, useState } from 'react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Gamepad2,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  hashPin,
  OperationType,
  SUPER_ADMIN_EMAIL,
} from '../firebase';
import { COPY, Lang } from '../i18n';
import { getOtpStatus, OtpChannel, requestOtp, verifyOtp } from '../otpClient';
import { AppSettings, FIELD_LIMITS, THEME_TOKENS, UserProfile } from '../types';
import { HERO_BANNER_SRC } from './MapArtwork';

interface AuthGateProps {
  lang: Lang;
  setLang: (lang: Lang) => void;
  firebaseUser: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  settings: AppSettings;
  onLoginSuccess: () => void;
  onProfileCreated: (profile: UserProfile) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  lang,
  setLang,
  firebaseUser,
  profile,
  profileLoading,
  settings,
  onLoginSuccess,
  onProfileCreated,
}) => {
  const t = COPY[lang];
  const theme = THEME_TOKENS[settings.accentTheme || 'amber'] || THEME_TOKENS.amber;
  const [mode, setMode] = useState<'register' | 'login'>(profile ? 'login' : 'register');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Registration form fields
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [ffIgn, setFfIgn] = useState('');
  const [ffUid, setFfUid] = useState('');
  const [phone, setPhone] = useState('');
  const [pinCreate, setPinCreate] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);

  // Login Password / PIN field
  const [pinInput, setPinInput] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);

  // Shared OTP delivery state (for Login with OTP & Reset Password with OTP)
  const [smsConfigured, setSmsConfigured] = useState(false);
  const [otpChannel, setOtpChannel] = useState<OtpChannel>('email');
  const [cooldown, setCooldown] = useState(0);

  // Login with OTP state
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginOtpDest, setLoginOtpDest] = useState('');
  const [loginPreviewOtp, setLoginPreviewOtp] = useState('');
  const [loginOtpCode, setLoginOtpCode] = useState('');

  // Password Reset with OTP state
  const [resetMode, setResetMode] = useState(false);
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtpDest, setResetOtpDest] = useState('');
  const [resetPreviewOtp, setResetPreviewOtp] = useState('');
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [showResetPwd, setShowResetPwd] = useState(false);

  useEffect(() => {
    getOtpStatus()
      .then((status) => setSmsConfigured(status.smsConfigured))
      .catch(() => setSmsConfigured(false));
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleGoogleSignIn = async (targetTab: 'register' | 'login') => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!displayName && cred.user.displayName) {
        setDisplayName(cred.user.displayName);
      }
      setMode(targetTab);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!firebaseUser) {
      setErrorMsg(
        lang === 'bn' ? 'প্রথমে Google অ্যাকাউন্ট দিয়ে যাচাই করুন।' : 'Verify your Google account first.'
      );
      return;
    }

    if (profile) {
      setMode('login');
      setSuccessMsg(t.alreadyRegisteredMsg);
      return;
    }

    const cleanName = displayName.trim();
    const cleanIgn = ffIgn.trim();
    const cleanUid = ffUid.trim();
    const cleanPhone = phone.trim();
    const cleanPwd = pinCreate.trim();

    if (cleanName.length < 2 || cleanName.length > FIELD_LIMITS.DISPLAY_NAME_MAX) {
      setErrorMsg(
        lang === 'bn' ? 'সঠিক নাম লিখুন (২–৬০ অক্ষর)।' : 'Enter a valid full name (2–60 characters).'
      );
      return;
    }
    if (cleanIgn.length < 2 || cleanIgn.length > FIELD_LIMITS.FF_IGN_MAX) {
      setErrorMsg(
        lang === 'bn'
          ? 'সঠিক Free Fire IGN লিখুন (২–৩০ অক্ষর)।'
          : 'Enter a valid Free Fire IGN (2–30 characters).'
      );
      return;
    }
    if (!FIELD_LIMITS.FF_UID_REGEX.test(cleanUid)) {
      setErrorMsg(
        lang === 'bn'
          ? 'Free Fire UID অবশ্যই ৬–১৫ সংখ্যার হতে হবে।'
          : 'Free Fire UID must be 6–15 digits.'
      );
      return;
    }
    if (!FIELD_LIMITS.PHONE_REGEX.test(cleanPhone)) {
      setErrorMsg(
        lang === 'bn'
          ? 'সঠিক ১০–১৫ ডিজিটের মোবাইল নাম্বার দিন।'
          : 'Enter a valid 10–15 digit phone number.'
      );
      return;
    }
    if (cleanPwd.length < FIELD_LIMITS.PASSWORD_MIN || cleanPwd.length > FIELD_LIMITS.PASSWORD_MAX) {
      setErrorMsg(
        lang === 'bn'
          ? `লগইন পাসওয়ার্ড / পিন ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} অক্ষরের হতে হবে।`
          : `Login password / PIN must be ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} characters.`
      );
      return;
    }

    setBusy(true);
    try {
      const pinHash = await hashPin(cleanPwd, firebaseUser.uid);
      const isSuperAdmin = firebaseUser.email === SUPER_ADMIN_EMAIL && firebaseUser.emailVerified;
      const newProfilePayload = {
        uid: firebaseUser.uid,
        displayName: cleanName,
        email: firebaseUser.email || '',
        phone: cleanPhone,
        ffIgn: cleanIgn,
        ffUid: cleanUid,
        pinHash,
        walletBalance: 0,
        totalWins: 0,
        totalKills: 0,
        matchesPlayed: 0,
        isBanned: false,
        role: isSuperAdmin ? ('admin' as const) : ('player' as const),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const userPath = `users/${firebaseUser.uid}`;
      try {
        await setDoc(doc(db, 'users', firebaseUser.uid), newProfilePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, userPath);
      }

      onProfileCreated({
        ...newProfilePayload,
        createdAt: undefined,
        updatedAt: undefined,
      });
      setPinCreate('');
      setMode('login');
      setSuccessMsg(t.regSuccessMsg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!firebaseUser) {
      setErrorMsg(
        lang === 'bn' ? 'প্রথমে Google দিয়ে সাইন ইন করুন।' : 'Please sign in with Google first.'
      );
      return;
    }
    if (!profile) {
      setMode('register');
      setErrorMsg(t.notRegisteredMsg);
      return;
    }
    if (profile.isBanned) {
      setErrorMsg(
        lang === 'bn'
          ? `আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে। সাপোর্টের জন্য ${settings.paymentPhone} নাম্বারে যোগাযোগ করুন।`
          : `Your account is suspended. Contact support at ${settings.paymentPhone}.`
      );
      return;
    }

    const cleanPwd = pinInput.trim();
    if (cleanPwd.length < FIELD_LIMITS.PASSWORD_MIN || cleanPwd.length > FIELD_LIMITS.PASSWORD_MAX) {
      setErrorMsg(t.wrongPinMsg);
      return;
    }

    setBusy(true);
    try {
      const candidateHash = await hashPin(cleanPwd, firebaseUser.uid);
      if (candidateHash !== profile.pinHash) {
        setErrorMsg(t.wrongPinMsg);
        setBusy(false);
        return;
      }
      onLoginSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendLoginOtp = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    if (!firebaseUser || !profile) return;
    if (profile.isBanned) {
      setErrorMsg(
        lang === 'bn'
          ? `আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে। সাপোর্টের জন্য ${settings.paymentPhone} নাম্বারে যোগাযোগ করুন।`
          : `Your account is suspended. Contact support at ${settings.paymentPhone}.`
      );
      return;
    }

    setBusy(true);
    try {
      const res = await requestOtp(firebaseUser, 'login', otpChannel, profile.phone);
      setLoginOtpSent(true);
      setLoginOtpDest(res.maskedDestination);
      setLoginPreviewOtp(res.previewOtp || '');
      setCooldown(30);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send login OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!firebaseUser || !profile) return;
    if (profile.isBanned) {
      setErrorMsg(
        lang === 'bn'
          ? `আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে।`
          : `Your account is suspended.`
      );
      return;
    }

    const cleanCode = loginOtpCode.trim();
    if (!FIELD_LIMITS.OTP_REGEX.test(cleanCode)) {
      setErrorMsg(lang === 'bn' ? '৬-ডিজিটের সঠিক OTP লিখুন।' : 'Enter a valid 6-digit OTP.');
      return;
    }

    setBusy(true);
    try {
      await verifyOtp(firebaseUser, 'login', cleanCode);
      setLoginOtpCode('');
      setLoginPreviewOtp('');
      onLoginSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP login failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetOtp = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    if (!firebaseUser || !profile) return;

    setBusy(true);
    try {
      const res = await requestOtp(firebaseUser, 'password_reset', otpChannel, profile.phone);
      setResetOtpSent(true);
      setResetOtpDest(res.maskedDestination);
      setResetPreviewOtp(res.previewOtp || '');
      setCooldown(30);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send reset OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!firebaseUser || !profile) return;

    const cleanCode = resetOtpCode.trim();
    const cleanNew = newPin.trim();
    const cleanConfirm = confirmNewPin.trim();

    if (!FIELD_LIMITS.OTP_REGEX.test(cleanCode)) {
      setErrorMsg(lang === 'bn' ? '৬-ডিজিটের সঠিক OTP লিখুন।' : 'Enter a valid 6-digit OTP.');
      return;
    }
    if (cleanNew.length < FIELD_LIMITS.PASSWORD_MIN || cleanNew.length > FIELD_LIMITS.PASSWORD_MAX) {
      setErrorMsg(
        lang === 'bn'
          ? `নতুন পাসওয়ার্ড ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} অক্ষরের হতে হবে।`
          : `New password must be ${FIELD_LIMITS.PASSWORD_MIN}–${FIELD_LIMITS.PASSWORD_MAX} characters.`
      );
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setErrorMsg(lang === 'bn' ? 'দুটি পাসওয়ার্ড একরকম হতে হবে।' : 'Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await verifyOtp(firebaseUser, 'password_reset', cleanCode);
      const newHash = await hashPin(cleanNew, firebaseUser.uid);
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          pinHash: newHash,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
      onProfileCreated({ ...profile, pinHash: newHash });
      setResetMode(false);
      setResetOtpSent(false);
      setResetOtpCode('');
      setResetPreviewOtp('');
      setNewPin('');
      setConfirmNewPin('');
      setSuccessMsg(
        lang === 'bn'
          ? 'OTP যাচাই করে নতুন পাসওয়ার্ড সেট হয়েছে! এবার লগইন করুন।'
          : 'Password updated after OTP verification! You can now log in.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchAccount = async () => {
    await signOut(auth);
    setPinInput('');
    setLoginOtpCode('');
    setLoginOtpSent(false);
    setLoginPreviewOtp('');
    setResetMode(false);
    setResetOtpSent(false);
    setErrorMsg('');
    setSuccessMsg('');
  };

  return (
    <div className="min-h-screen bg-[#0A0D12] text-[#F3F4F6] flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-[#0A0D12]/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-xl font-bold tracking-tight text-white font-display whitespace-nowrap shrink-0">
            {settings.appName}
          </span>
          <div className="hidden md:flex items-center gap-6 text-sm text-slate-400">
            <span className="whitespace-nowrap shrink-0">{t.authStep1}</span>
            <span aria-hidden="true">/</span>
            <span className="whitespace-nowrap shrink-0">{t.authStep2}</span>
            <span aria-hidden="true">/</span>
            <span className="whitespace-nowrap shrink-0">{t.authStep3}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-white/15 bg-[#111620] hover:bg-[#171E2B] text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'English' : 'বাংলা'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Portal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Visual & Official Info Panel */}
        <section className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 bg-[#111620] flex flex-col justify-between min-h-[420px]">
          <img
            src={HERO_BANNER_SRC}
            alt="Khan Tournament Battle Royale Arena"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0D12] via-[#0A0D12]/75 to-[#0A0D12]/35" />

          <div className="relative z-10 p-8 flex flex-col justify-between h-full gap-8">
            <div className={`flex items-center gap-3 text-xs font-medium ${theme.text}`}>
              <span>{settings.appTagline || t.appTagline}</span>
              <span aria-hidden="true">·</span>
              <span>Free Fire Custom Rooms</span>
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight text-balance">
                {t.authHeadline}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                {t.authSubtext}
              </p>

              <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="bg-[#0A0D12]/80 border border-white/10 rounded-xl p-4">
                  <div className="text-xs text-slate-400 mb-1">{t.officialUpiLabel}</div>
                  <div className={`font-mono font-semibold ${theme.text}`}>{settings.upiId}</div>
                </div>
                <a
                  href={`https://wa.me/${(() => {
                    const d = (settings.supportWhatsapp || settings.paymentPhone).replace(/\D/g, '');
                    return d.length === 10 ? `91${d}` : d;
                  })()}?text=${encodeURIComponent(
                    `Hello ${settings.appName} Support, I need help with registration/login.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#0A0D12]/80 border border-white/10 hover:border-emerald-500/40 rounded-xl p-4 block transition-colors"
                >
                  <div className="text-xs text-slate-400 mb-1">
                    {t.officialPhoneLabel} · WhatsApp Support
                  </div>
                  <div className="font-mono font-semibold text-emerald-400">
                    {settings.supportWhatsapp || settings.paymentPhone}
                  </div>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Right 2-Step Register -> Login Panel */}
        <section className="lg:col-span-6 bg-[#111620] border border-white/10 rounded-2xl p-6 sm:p-8 flex flex-col justify-center">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0A0D12] border border-white/10 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'register' ? theme.btn : 'text-slate-300 hover:text-white'
              }`}
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              {t.registerTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'login' ? theme.btn : 'text-slate-300 hover:text-white'
              }`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              {t.loginTab}
            </button>
          </div>

          {/* Alerts */}
          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {profileLoading ? (
            <div className="py-12 text-center text-sm text-slate-400">
              {lang === 'bn' ? 'অ্যাকাউন্ট তথ্য যাচাই করা হচ্ছে...' : 'Checking account registration...'}
            </div>
          ) : mode === 'register' ? (
            <div className="space-y-5">
              {settings.registrationEnabled === false &&
              firebaseUser?.email !== SUPER_ADMIN_EMAIL ? (
                <div className="p-5 rounded-xl bg-[#0A0D12] border border-amber-500/30 text-sm text-amber-200 space-y-2">
                  <div className="font-semibold">
                    {lang === 'bn'
                      ? 'নতুন রেজিস্ট্রেশন সাময়িকভাবে বন্ধ আছে'
                      : 'New registrations are currently paused'}
                  </div>
                  <p className="text-xs text-slate-400">
                    {lang === 'bn'
                      ? `অ্যাডমিন নতুন রেজিস্ট্রেশন বন্ধ রেখেছেন। সাহায্যের জন্য ${settings.supportWhatsapp || settings.paymentPhone} নাম্বারে যোগাযোগ করুন।`
                      : `The admin has temporarily paused new player signups. Contact ${settings.supportWhatsapp || settings.paymentPhone}.`}
                  </p>
                </div>
              ) : !firebaseUser ? (
                <div className="space-y-4 py-4">
                  <div className="p-4 rounded-xl bg-[#0A0D12] border border-white/10 text-sm text-slate-300 leading-relaxed">
                    {lang === 'bn'
                      ? 'ধাপ ১: প্রথমে আপনার Google অ্যাকাউন্ট যাচাই করুন, তারপর Free Fire IGN, UID ও পাসওয়ার্ড দিয়ে রেজিস্ট্রেশন সম্পন্ন করুন।'
                      : 'Step 1: Verify your Google account, then complete your Free Fire IGN, UID, and password registration.'}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleGoogleSignIn('register')}
                    className={`w-full py-3 px-5 rounded-xl disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${theme.btn}`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    {t.verifyGoogleBtn}
                  </button>
                </div>
              ) : profile ? (
                <div className="p-5 rounded-xl bg-[#0A0D12] border border-white/10 space-y-4">
                  <p className="text-sm text-slate-200">{t.alreadyRegisteredMsg}</p>
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <span>{profile.ffIgn}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">UID {profile.ffUid}</span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setMode('login')}
                      className={`px-4 py-2.5 rounded-lg font-semibold text-sm whitespace-nowrap ${theme.btn}`}
                    >
                      {t.loginTab}
                    </button>
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className="px-4 py-2.5 rounded-lg border border-white/15 hover:bg-white/5 text-slate-300 text-sm whitespace-nowrap"
                    >
                      {lang === 'bn' ? 'অন্য অ্যাকাউন্ট' : 'Switch Account'}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCompleteRegistration} className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-white/10">
                    <span>{firebaseUser.email}</span>
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className={`${theme.text} hover:underline whitespace-nowrap`}
                    >
                      {lang === 'bn' ? 'পরিবর্তন করুন' : 'Change'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {t.fullNameLabel}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.DISPLAY_NAME_MAX}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Samir Khan"
                        className={`w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none ${theme.ring}`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {t.phoneLabel}
                      </label>
                      <div className="relative">
                        <Smartphone className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                        <input
                          type="tel"
                          required
                          maxLength={15}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="9907386094"
                          className={`w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white focus:outline-none ${theme.ring}`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {t.ffIgnLabel}
                      </label>
                      <div className="relative">
                        <Gamepad2 className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                        <input
                          type="text"
                          required
                          maxLength={FIELD_LIMITS.FF_IGN_MAX}
                          value={ffIgn}
                          onChange={(e) => setFfIgn(e.target.value)}
                          placeholder="KHAN_OP"
                          className={`w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none ${theme.ring}`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {t.ffUidLabel}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={15}
                        value={ffUid}
                        onChange={(e) => setFfUid(e.target.value.replace(/\D/g, ''))}
                        placeholder="1847295012"
                        className={`w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white focus:outline-none ${theme.ring}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      {t.pinCreateLabel}
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                      <input
                        type={showRegPwd ? 'text' : 'password'}
                        required
                        maxLength={FIELD_LIMITS.PASSWORD_MAX}
                        value={pinCreate}
                        onChange={(e) => setPinCreate(e.target.value)}
                        placeholder="••••••••"
                        className={`w-full pl-9 pr-10 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none ${theme.ring}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPwd((v) => !v)}
                        className="absolute right-3 top-3 text-slate-400 hover:text-white"
                      >
                        {showRegPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className={`w-full py-3 px-5 rounded-xl disabled:opacity-60 font-semibold text-sm transition-colors whitespace-nowrap ${theme.btn}`}
                  >
                    {busy ? (lang === 'bn' ? 'সংরক্ষণ হচ্ছে...' : 'Registering...') : t.completeRegBtn}
                  </button>
                </form>
              )}
            </div>
          ) : (
            /* LOGIN TAB */
            <div className="space-y-5">
              {!firebaseUser ? (
                <div className="space-y-4 py-4">
                  <div className="p-4 rounded-xl bg-[#0A0D12] border border-white/10 text-sm text-slate-300 leading-relaxed">
                    {lang === 'bn'
                      ? 'আপনার রেজিস্টার্ড Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন, তারপর পাসওয়ার্ড বা ৬-ডিজিটের OTP দিয়ে এরিনায় প্রবেশ করুন।'
                      : 'Sign in with your registered Google account, then unlock access with your Password or a 6-digit OTP.'}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleGoogleSignIn('login')}
                    className={`w-full py-3 px-5 rounded-xl disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${theme.btn}`}
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    {t.loginGoogleBtn}
                  </button>
                </div>
              ) : !profile ? (
                <div className="p-5 rounded-xl bg-[#0A0D12] border border-white/10 space-y-4">
                  <p className="text-sm text-amber-300">{t.notRegisteredMsg}</p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setMode('register')}
                      className={`px-4 py-2.5 rounded-lg font-semibold text-sm whitespace-nowrap ${theme.btn}`}
                    >
                      {t.registerTab}
                    </button>
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className="px-4 py-2.5 rounded-lg border border-white/15 hover:bg-white/5 text-slate-300 text-sm whitespace-nowrap"
                    >
                      {lang === 'bn' ? 'অন্য অ্যাকাউন্ট' : 'Switch Account'}
                    </button>
                  </div>
                </div>
              ) : resetMode ? (
                <form onSubmit={handleResetPin} className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#0A0D12] border border-white/10 space-y-3">
                    <div className="text-sm font-semibold text-white">
                      {lang === 'bn'
                        ? 'OTP দিয়ে পাসওয়ার্ড পরিবর্তন করুন'
                        : 'Reset Password with OTP Verification'}
                    </div>
                    <div className="text-xs text-slate-400">
                      {profile.ffIgn} · <span className="font-mono">{profile.email}</span>
                    </div>

                    {smsConfigured && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setOtpChannel('email')}
                          className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                            otpChannel === 'email'
                              ? `${theme.border} bg-white/5 text-white`
                              : 'border-white/10 text-slate-400'
                          }`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Email OTP
                        </button>
                        <button
                          type="button"
                          onClick={() => setOtpChannel('sms')}
                          className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                            otpChannel === 'sms'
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
                      onClick={handleSendResetOtp}
                      className={`w-full py-2 px-4 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 ${theme.btn}`}
                    >
                      {cooldown > 0
                        ? lang === 'bn'
                          ? `অপেক্ষা করুন (${cooldown}s)`
                          : `Resend in ${cooldown}s`
                        : resetOtpSent
                          ? t.resendOtpBtn
                          : t.sendOtpBtn}
                    </button>

                    {resetOtpSent && (
                      <div className="pt-1 text-xs space-y-1">
                        <div className="text-emerald-300">
                          {lang === 'bn'
                            ? `OTP পাঠানো হয়েছে: ${resetOtpDest}`
                            : `OTP sent to ${resetOtpDest}`}
                        </div>
                        {resetPreviewOtp && (
                          <div className="text-amber-300 font-mono">
                            Preview OTP: <span className="font-bold tracking-widest">{resetPreviewOtp}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {t.otpCodeLabel}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={resetOtpCode}
                      onChange={(e) => setResetOtpCode(e.target.value.replace(/\D/g, ''))}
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
                        type={showResetPwd ? 'text' : 'password'}
                        required
                        maxLength={FIELD_LIMITS.PASSWORD_MAX}
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value)}
                        placeholder="••••••••"
                        className={`w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none ${theme.ring}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPwd((v) => !v)}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                      >
                        {showResetPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {t.confirmPasswordLabel}
                    </label>
                    <input
                      type={showResetPwd ? 'text' : 'password'}
                      required
                      maxLength={FIELD_LIMITS.PASSWORD_MAX}
                      value={confirmNewPin}
                      onChange={(e) => setConfirmNewPin(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none ${theme.ring}`}
                    />
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={busy || !resetOtpSent}
                      className={`flex-1 px-4 py-2.5 rounded-lg font-semibold text-sm whitespace-nowrap disabled:opacity-50 ${theme.btn}`}
                    >
                      {busy
                        ? lang === 'bn'
                          ? 'যাচাই হচ্ছে...'
                          : 'Verifying...'
                        : t.updatePasswordOtpBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetMode(false);
                        setErrorMsg('');
                      }}
                      className="px-4 py-2.5 rounded-lg border border-white/15 text-slate-300 text-sm whitespace-nowrap"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-5">
                  <div className="p-4 rounded-xl bg-[#0A0D12] border border-white/10 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">{profile.ffIgn}</div>
                      <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                        <span className="font-mono">UID {profile.ffUid}</span>
                        <span aria-hidden="true">·</span>
                        <span>{profile.displayName}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className={`text-xs ${theme.text} hover:underline whitespace-nowrap shrink-0`}
                    >
                      {lang === 'bn' ? 'অ্যাকাউন্ট বদলান' : 'Switch'}
                    </button>
                  </div>

                  {/* Login Method Tabs: Password vs OTP */}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#0A0D12] border border-white/10 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('password');
                        setErrorMsg('');
                      }}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        loginMethod === 'password'
                          ? 'bg-white/10 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t.loginPasswordMethod}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('otp');
                        setErrorMsg('');
                      }}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        loginMethod === 'otp'
                          ? 'bg-white/10 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t.loginOtpMethod}
                    </button>
                  </div>

                  {loginMethod === 'password' ? (
                    <form onSubmit={handlePinLogin} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          {t.pinEnterLabel}
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                          <input
                            type={showLoginPwd ? 'text' : 'password'}
                            required
                            maxLength={FIELD_LIMITS.PASSWORD_MAX}
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value)}
                            placeholder="••••••••"
                            className={`w-full pl-9 pr-10 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none ${theme.ring}`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPwd((v) => !v)}
                            className="absolute right-3 top-3 text-slate-400 hover:text-white"
                          >
                            {showLoginPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className={`w-full py-3 px-5 rounded-xl disabled:opacity-60 font-semibold text-sm transition-colors whitespace-nowrap ${theme.btn}`}
                      >
                        {busy ? (lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Verifying...') : t.loginArenaBtn}
                      </button>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setResetMode(true);
                            setErrorMsg('');
                            setSuccessMsg('');
                          }}
                          className={`text-xs text-slate-400 hover:${theme.text} transition-colors`}
                        >
                          {t.resetPinBtn}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
                      <div className="p-3.5 rounded-xl bg-[#0A0D12] border border-white/10 space-y-3 text-xs">
                        <div className="flex items-center justify-between text-slate-400">
                          <span>{lang === 'bn' ? 'যাচাইকৃত অ্যাকাউন্ট:' : 'Verified account:'}</span>
                          <span className="font-mono text-slate-200">{profile.email}</span>
                        </div>

                        {smsConfigured && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setOtpChannel('email')}
                              className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                                otpChannel === 'email'
                                  ? `${theme.border} bg-white/5 text-white`
                                  : 'border-white/10 text-slate-400'
                              }`}
                            >
                              <Mail className="w-3.5 h-3.5" />
                              Email OTP
                            </button>
                            <button
                              type="button"
                              onClick={() => setOtpChannel('sms')}
                              className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                                otpChannel === 'sms'
                                  ? `${theme.border} bg-white/5 text-white`
                                  : 'border-white/10 text-slate-400'
                              }`}
                            >
                              <Smartphone className="w-3.5 h-3.5" />
                              SMS ({profile.phone})
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={busy || cooldown > 0}
                          onClick={handleSendLoginOtp}
                          className={`w-full py-2.5 px-4 rounded-lg font-semibold text-xs transition-colors disabled:opacity-60 ${theme.btn}`}
                        >
                          {cooldown > 0
                            ? lang === 'bn'
                              ? `অপেক্ষা করুন (${cooldown}s)`
                              : `Resend in ${cooldown}s`
                            : loginOtpSent
                              ? t.resendOtpBtn
                              : t.sendOtpBtn}
                        </button>

                        {loginOtpSent && (
                          <div className="space-y-1 pt-1">
                            <div className="text-emerald-300 flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 shrink-0" />
                              <span>
                                {lang === 'bn'
                                  ? `OTP পাঠানো হয়েছে: ${loginOtpDest}`
                                  : `OTP sent to ${loginOtpDest}`}
                              </span>
                            </div>
                            {loginPreviewOtp && (
                              <div className="text-amber-300 font-mono">
                                Preview OTP:{' '}
                                <span className="font-bold tracking-widest">{loginPreviewOtp}</span>
                                <p className="font-sans text-[11px] text-slate-400 mt-0.5">
                                  {lang === 'bn'
                                    ? 'লাইভ ইমেইল/SMS পাঠাতে Secrets-এ RESEND_API_KEY, SMTP বা TWILIO সেট করুন।'
                                    : 'Preview mode active. Add RESEND_API_KEY, SMTP, or TWILIO in Secrets for live email/SMS.'}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          {t.otpCodeLabel}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          maxLength={6}
                          value={loginOtpCode}
                          onChange={(e) => setLoginOtpCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="123456"
                          className={`w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono tracking-[0.35em] text-white focus:outline-none ${theme.ring}`}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy || !loginOtpSent}
                        className={`w-full py-3 px-5 rounded-xl disabled:opacity-50 font-semibold text-sm transition-colors whitespace-nowrap ${theme.btn}`}
                      >
                        {busy ? (lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Verifying...') : t.verifyOtpLoginBtn}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
