import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  AlertCircle,
  MessageCircle,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { COPY, Lang } from '../i18n';
import {
  AppSettings,
  DepositRequest,
  FIELD_LIMITS,
  THEME_TOKENS,
  UserProfile,
  WalletTransaction,
  WithdrawalRequest,
} from '../types';

function formatWhatsappHref(rawPhone: string, message: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(message)}`;
}

interface WalletViewProps {
  lang: Lang;
  profile: UserProfile;
  settings: AppSettings;
  prefillAmount?: number;
  transactions: WalletTransaction[];
}

export const WalletView: React.FC<WalletViewProps> = ({
  lang,
  profile,
  settings,
  prefillAmount,
  transactions,
}) => {
  const t = COPY[lang];
  const [activeTab, setActiveTab] = useState<'deposit' | 'withdraw' | 'history'>('deposit');

  // Deposit state
  const [depositAmount, setDepositAmount] = useState<string>(
    String(prefillAmount && prefillAmount >= settings.minDeposit ? prefillAmount : 50)
  );
  const [paymentMethod, setPaymentMethod] = useState<'PhonePe' | 'GPay' | 'Paytm' | 'UPI'>('PhonePe');
  const [utrNumber, setUtrNumber] = useState('');
  const [senderPhone, setSenderPhone] = useState(profile.phone || '');
  const [depositBusy, setDepositBusy] = useState(false);

  // Withdraw state
  const [withdrawAmount, setWithdrawAmount] = useState(String(settings.minWithdraw));
  const [payoutUpi, setPayoutUpi] = useState('');
  const [payoutPhone, setPayoutPhone] = useState(profile.phone || '');
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  // Feedback & Lists
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [deposits, setDeposits] = useState<DepositRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);

  useEffect(() => {
    if (prefillAmount && prefillAmount > 0) {
      setDepositAmount(String(Math.max(settings.minDeposit, prefillAmount)));
      setActiveTab('deposit');
    }
  }, [prefillAmount, settings.minDeposit]);

  useEffect(() => {
    const depPath = 'deposits';
    const depQ = query(collection(db, depPath), where('uid', '==', profile.uid), limit(25));
    const unsubDep = onSnapshot(
      depQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DepositRequest, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setDeposits(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, depPath)
    );

    const wPath = 'withdrawals';
    const wQ = query(collection(db, wPath), where('uid', '==', profile.uid), limit(25));
    const unsubW = onSnapshot(
      wQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WithdrawalRequest, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setWithdrawals(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, wPath)
    );

    return () => {
      unsubDep();
      unsubW();
    };
  }, [profile.uid]);

  const theme = THEME_TOKENS[settings.accentTheme || 'amber'] || THEME_TOKENS.amber;
  const supportPhone = settings.supportWhatsapp || settings.paymentPhone;
  const numericDeposit = Number(depositAmount) || 0;
  const payAmount = numericDeposit > 0 ? numericDeposit : settings.minDeposit;
  const upiDeepLink = `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(
    settings.appName
  )}&am=${payAmount}&cu=INR&tn=${encodeURIComponent(
    `${settings.appName} - ${profile.ffIgn} (${profile.ffUid})`
  )}`;

  const supportMsg =
    lang === 'bn'
      ? `নমস্কার ${settings.appName}, আমি পেমেন্ট/ওয়ালেট সংক্রান্ত সাহায্য চাই।\nIGN: ${profile.ffIgn}\nFF UID: ${profile.ffUid}\nAmount: ₹${payAmount}${
          utrNumber ? `\nUTR: ${utrNumber}` : ''
        }`
      : `Hello ${settings.appName} Support, I need assistance with my wallet/payment.\nIGN: ${profile.ffIgn}\nFF UID: ${profile.ffUid}\nAmount: ₹${payAmount}${
          utrNumber ? `\nUTR: ${utrNumber}` : ''
        }`;
  const whatsappHref = formatWhatsappHref(supportPhone, supportMsg);

  const handleCopy = async (value: string, key: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const amount = Number(depositAmount);
    const cleanUtr = utrNumber.trim();
    const cleanPhone = senderPhone.trim();

    if (!Number.isFinite(amount) || amount < settings.minDeposit || amount > 50000) {
      setStatusMsg({
        type: 'err',
        text:
          lang === 'bn'
            ? `সর্বনিম্ন ₹${settings.minDeposit} থেকে সর্বোচ্চ ₹50,000 ডিপোজিট করা যাবে।`
            : `Deposit must be between ₹${settings.minDeposit} and ₹50,000.`,
      });
      return;
    }
    if (cleanUtr.length < 6 || cleanUtr.length > FIELD_LIMITS.UTR_MAX) {
      setStatusMsg({
        type: 'err',
        text:
          lang === 'bn'
            ? 'সঠিক UTR / Transaction Reference নাম্বার দিন (কমপক্ষে ৬ অক্ষর)।'
            : 'Enter a valid UTR / Transaction Reference ID (min 6 characters).',
      });
      return;
    }
    if (!FIELD_LIMITS.PHONE_REGEX.test(cleanPhone)) {
      setStatusMsg({
        type: 'err',
        text: lang === 'bn' ? 'সঠিক মোবাইল নাম্বার দিন।' : 'Enter a valid phone number.',
      });
      return;
    }

    setDepositBusy(true);
    const depId = `dep_${profile.uid.slice(0, 8)}_${Date.now()}`;
    const path = `deposits/${depId}`;
    try {
      await setDoc(doc(db, 'deposits', depId), {
        uid: profile.uid,
        playerName: profile.displayName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        ffIgn: profile.ffIgn.slice(0, FIELD_LIMITS.FF_IGN_MAX),
        phone: cleanPhone,
        amount,
        utrNumber: cleanUtr,
        paymentMethod,
        upiIdUsed: settings.upiId,
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setUtrNumber('');
      setStatusMsg({
        type: 'ok',
        text:
          lang === 'bn'
            ? 'আপনার পেমেন্ট রিকোয়েস্ট জমা হয়েছে! অ্যাডমিন যাচাই করেই আপনার ওয়ালেটে টাকা যোগ করে দেবেন।'
            : 'Deposit request submitted! Your wallet will be credited as soon as the admin verifies the UTR.',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setDepositBusy(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const amount = Number(withdrawAmount);
    const cleanUpi = payoutUpi.trim();
    const cleanPhone = payoutPhone.trim();

    if (!Number.isFinite(amount) || amount < settings.minWithdraw || amount > 50000) {
      setStatusMsg({
        type: 'err',
        text:
          lang === 'bn'
            ? `সর্বনিম্ন উইথড্র ₹${settings.minWithdraw}।`
            : `Minimum withdrawal is ₹${settings.minWithdraw}.`,
      });
      return;
    }
    if (amount > profile.walletBalance) {
      setStatusMsg({
        type: 'err',
        text: lang === 'bn' ? 'ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই।' : 'Insufficient wallet balance.',
      });
      return;
    }
    if (cleanUpi.length < 5 || cleanUpi.length > 80) {
      setStatusMsg({
        type: 'err',
        text: lang === 'bn' ? 'আপনার সঠিক UPI আইডি লিখুন।' : 'Enter a valid payout UPI ID.',
      });
      return;
    }
    if (!FIELD_LIMITS.PHONE_REGEX.test(cleanPhone)) {
      setStatusMsg({
        type: 'err',
        text: lang === 'bn' ? 'সঠিক পেমেন্ট মোবাইল নাম্বার দিন।' : 'Enter a valid payout phone number.',
      });
      return;
    }

    setWithdrawBusy(true);
    const wId = `wd_${profile.uid.slice(0, 8)}_${Date.now()}`;
    const txId = `txwd_${profile.uid.slice(0, 8)}_${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'withdrawals', wId), {
        uid: profile.uid,
        ffIgn: profile.ffIgn,
        payoutUpi: cleanUpi,
        payoutPhone: cleanPhone,
        amount,
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'users', profile.uid), {
        walletBalance: profile.walletBalance - amount,
        lastWithdrawalId: wId,
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'transactions', txId), {
        uid: profile.uid,
        type: 'withdrawal',
        amount,
        description: `Withdrawal to ${cleanUpi}`.slice(0, 160),
        referenceId: wId,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setStatusMsg({
        type: 'ok',
        text:
          lang === 'bn'
            ? 'উইথড্র রিকোয়েস্ট পাঠানো হয়েছে! অ্যাডমিন পেমেন্ট করলে এখানে স্ট্যাটাস আপডেট হবে।'
            : 'Withdrawal request submitted! Admin will transfer your prize to your UPI shortly.',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `withdrawals/${wId}`);
    } finally {
      setWithdrawBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Wallet Summary */}
      <section className="bg-[#111620] border border-white/10 rounded-2xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-amber-400" />
            <span>{t.kpiWallet}</span>
          </div>
          <div className="text-4xl font-bold font-mono tabular-nums text-white">
            ₹{profile.walletBalance.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-slate-400">
            {profile.ffIgn} · UID {profile.ffUid}
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex items-center gap-1 p-1 bg-[#0A0D12] border border-white/10 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setActiveTab('deposit');
              setStatusMsg(null);
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'deposit'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {t.addCash}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('withdraw');
              setStatusMsg(null);
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'withdraw'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {lang === 'bn' ? 'উইথড্র' : 'Withdraw'}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              setStatusMsg(null);
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {lang === 'bn' ? 'লেনদেন' : 'Ledger'} ({transactions.length})
          </button>
        </div>
      </section>

      {statusMsg && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {activeTab === 'deposit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Official UPI QR & Payment Details */}
          <div className="lg:col-span-5 bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-white">{t.depositTitle}</h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">{t.scanQrInstruction}</p>
            </div>

            <div className="bg-white p-4 rounded-xl w-fit mx-auto">
              <QRCodeSVG value={upiDeepLink} size={184} level="M" />
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[#0A0D12] border border-white/10 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-400">{t.officialUpiLabel}</div>
                  <div className={`font-mono font-bold text-sm ${theme.text}`}>{settings.upiId}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(settings.upiId, 'upi')}
                  className="px-3 py-1.5 rounded-lg bg-[#171E2B] hover:bg-white/10 text-xs text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedKey === 'upi' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'upi' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0A0D12] border border-white/10 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-400">{t.officialPhoneLabel}</div>
                  <div className="font-mono font-bold text-white text-sm">{settings.paymentPhone}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(settings.paymentPhone, 'phone')}
                  className="px-3 py-1.5 rounded-lg bg-[#171E2B] hover:bg-white/10 text-xs text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedKey === 'phone' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'phone' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <a
                href={upiDeepLink}
                className={`w-full py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${theme.btn}`}
              >
                <Smartphone className="w-4 h-4" />
                {lang === 'bn'
                  ? `UPI অ্যাপ দিয়ে ₹${payAmount} পেমেন্ট করুন`
                  : `Pay ₹${payAmount} via UPI App`}
              </a>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                {lang === 'bn'
                  ? `WhatsApp কাস্টমার সাপোর্ট (${supportPhone})`
                  : `WhatsApp Customer Support (${supportPhone})`}
              </a>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                {lang === 'bn'
                  ? `UPI পেমেন্ট সরাসরি ${settings.upiId}-তে রিসিভ হয়। পেমেন্টের পর UTR নাম্বার ফর্মে জমা দিন অথবা দ্রুত ভেরিফিকেশনের জন্য WhatsApp-এ পাঠান।`
                  : `UPI transfers go directly to ${settings.upiId}. Submit the 12-digit UTR below or tap WhatsApp for fast verification.`}
              </p>
            </div>
          </div>

          {/* Right: UTR Verification Form + Recent Deposits */}
          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={handleDepositSubmit}
              className="bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-5"
            >
              <h3 className="text-base font-bold text-white">
                {lang === 'bn' ? 'পেমেন্ট ভেরিফিকেশন ফর্ম' : 'Submit Payment Verification'}
              </h3>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">
                  {lang === 'bn' ? 'টাকার পরিমাণ নির্বাচন করুন (₹)' : 'Select Amount (₹)'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {[20, 50, 100, 200, 500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepositAmount(String(amt))}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors whitespace-nowrap ${
                        depositAmount === String(amt)
                          ? 'bg-amber-500 border-amber-500 text-slate-950'
                          : 'bg-[#0A0D12] border-white/15 text-slate-300 hover:border-amber-500/40'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={settings.minDeposit}
                  max={50000}
                  required
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    {lang === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment App'}
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as 'PhonePe' | 'GPay' | 'Paytm' | 'UPI')
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="PhonePe">PhonePe</option>
                    <option value="GPay">Google Pay</option>
                    <option value="Paytm">Paytm</option>
                    <option value="UPI">Other UPI App</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    {lang === 'bn' ? 'যেই নাম্বার থেকে টাকা পাঠিয়েছেন' : 'Sender Mobile Number'}
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={15}
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="9907386094"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {lang === 'bn'
                    ? '১২ ডিজিটের UTR / Transaction Reference নাম্বার'
                    : '12-Digit UTR / Transaction Reference ID'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.UTR_MAX}
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="e.g. 432910857321"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={depositBusy}
                className="w-full py-3 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
              >
                {depositBusy
                  ? lang === 'bn'
                    ? 'জমা হচ্ছে...'
                    : 'Submitting...'
                  : t.submitDepositBtn}
              </button>
            </form>

            {/* Player's Deposit Requests */}
            <div className="bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-white">
                {lang === 'bn' ? 'আপনার ডিপোজিট রিকোয়েস্ট' : 'Your Deposit Requests'}
              </h3>
              {deposits.length === 0 ? (
                <p className="text-xs text-slate-400">
                  {lang === 'bn' ? 'এখনো কোনো ডিপোজিট রিকোয়েস্ট নেই।' : 'No deposit requests yet.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-400 border-b border-white/10">
                      <tr>
                        <th className="pb-2.5 font-medium">UTR</th>
                        <th className="pb-2.5 font-medium">Method</th>
                        <th className="pb-2.5 font-medium text-right">Amount</th>
                        <th className="pb-2.5 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {deposits.map((d) => (
                        <tr key={d.id}>
                          <td className="py-2.5 font-mono text-slate-200">{d.utrNumber}</td>
                          <td className="py-2.5 text-slate-400">{d.paymentMethod}</td>
                          <td className="py-2.5 font-mono text-right text-white">₹{d.amount}</td>
                          <td
                            className={`py-2.5 text-right font-semibold uppercase ${
                              d.status === 'approved'
                                ? 'text-emerald-400'
                                : d.status === 'rejected'
                                ? 'text-red-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {d.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'withdraw' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleWithdrawSubmit}
            className="lg:col-span-6 bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-white">{t.withdrawTitle}</h2>
            <p className="text-xs text-slate-400">
              {lang === 'bn'
                ? `সর্বনিম্ন উইথড্র ₹${settings.minWithdraw}। আপনার নিজের PhonePe / GPay / UPI আইডি দিন।`
                : `Minimum withdrawal ₹${settings.minWithdraw}. Enter your own UPI ID for payout.`}
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'bn' ? 'টাকার পরিমাণ (₹)' : 'Amount (₹)'}
              </label>
              <input
                type="number"
                min={settings.minWithdraw}
                max={50000}
                required
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'bn' ? 'আপনার UPI আইডি' : 'Your Payout UPI ID'}
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={payoutUpi}
                onChange={(e) => setPayoutUpi(e.target.value)}
                placeholder="yourname@ybl"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'bn' ? 'মোবাইল নাম্বার' : 'Payout Mobile Number'}
              </label>
              <input
                type="tel"
                required
                maxLength={15}
                value={payoutPhone}
                onChange={(e) => setPayoutPhone(e.target.value)}
                placeholder="9907386094"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <button
              type="submit"
              disabled={withdrawBusy}
              className="w-full py-3 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
            >
              {withdrawBusy
                ? lang === 'bn'
                  ? 'প্রসেসিং হচ্ছে...'
                  : 'Submitting...'
                : t.submitWithdrawBtn}
            </button>
          </form>

          <div className="lg:col-span-6 bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white">
              {lang === 'bn' ? 'উইথড্র রিকোয়েস্ট স্ট্যাটাস' : 'Withdrawal Requests'}
            </h3>
            {withdrawals.length === 0 ? (
              <p className="text-xs text-slate-400">
                {lang === 'bn' ? 'এখনো কোনো উইথড্র রিকোয়েস্ট নেই।' : 'No withdrawal requests yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="pb-2.5 font-medium">UPI</th>
                      <th className="pb-2.5 font-medium text-right">Amount</th>
                      <th className="pb-2.5 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="py-2.5 font-mono text-slate-200">{w.payoutUpi}</td>
                        <td className="py-2.5 font-mono text-right text-white">₹{w.amount}</td>
                        <td
                          className={`py-2.5 text-right font-semibold uppercase ${
                            w.status === 'paid'
                              ? 'text-emerald-400'
                              : w.status === 'rejected'
                              ? 'text-red-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {w.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white">{t.txHistoryTitle}</h2>
          {transactions.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              {lang === 'bn' ? 'কোনো লেনদেন পাওয়া যায়নি।' : 'No wallet transactions recorded yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="pb-2.5 font-medium">Type</th>
                    <th className="pb-2.5 font-medium">Description</th>
                    <th className="pb-2.5 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {transactions.map((tx) => {
                    const isCredit =
                      tx.type === 'deposit' || tx.type === 'prize_win' || tx.type === 'refund';
                    return (
                      <tr key={tx.id}>
                        <td className="py-3 font-medium text-slate-300 uppercase">
                          <span className="inline-flex items-center gap-1.5">
                            {isCredit ? (
                              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5 text-amber-400" />
                            )}
                            {tx.type.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 text-slate-300">{tx.description}</td>
                        <td
                          className={`py-3 font-mono font-bold text-right ${
                            isCredit ? 'text-emerald-400' : 'text-slate-200'
                          }`}
                        >
                          {isCredit ? '+' : '-'}₹{tx.amount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
