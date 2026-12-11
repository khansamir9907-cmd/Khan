import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { KeyRound, LogOut, Menu, MessageCircle, X } from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  SUPER_ADMIN_EMAIL,
} from './firebase';
import { COPY, Lang } from './i18n';
import {
  AppSettings,
  DEFAULT_APP_SETTINGS,
  THEME_TOKENS,
  Tournament,
  UserProfile,
  WalletTransaction,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { TournamentArena } from './components/TournamentArena';
import { MyMatchesView } from './components/MyMatchesView';
import { WalletView } from './components/WalletView';
import { AdminPanel } from './components/AdminPanel';
import { ChangePasswordModal } from './components/ChangePasswordModal';

type NavPage = 'tournaments' | 'matches' | 'wallet' | 'admin';

function KhanTournamentApp() {
  const [lang, setLang] = useState<Lang>('bn');
  const t = COPY[lang];

  // Auth & Session Lock State (Enforces Register -> Login -> Play)
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);

  // App Data
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentsLoading, setTournamentsLoading] = useState(false);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [localJoinedIds, setLocalJoinedIds] = useState<Set<string>>(new Set());

  // Navigation
  const [page, setPage] = useState<NavPage>('tournaments');
  const [walletPrefill, setWalletPrefill] = useState<number | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);

  // 1. Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setSessionUnlocked(false);
        setIsAdminUser(false);
      }
    });
    return unsub;
  }, []);

  // 2. Subscribe to User Profile & Admin Status + Global Settings when authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    setProfileLoading(true);
    const userPath = `users/${firebaseUser.uid}`;
    const unsubUser = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          setProfile(null);
        }
        setProfileLoading(false);
      },
      (err) => {
        setProfileLoading(false);
        handleFirestoreError(err, OperationType.GET, userPath);
      }
    );

    const checkAdmin = async () => {
      if (firebaseUser.email === SUPER_ADMIN_EMAIL && firebaseUser.emailVerified) {
        setIsAdminUser(true);
        return;
      }
      try {
        const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
        setIsAdminUser(adminSnap.exists());
      } catch {
        setIsAdminUser(false);
      }
    };
    checkAdmin();

    const unsubSettings = onSnapshot(
      doc(db, 'app_settings', 'global'),
      (snap) => {
        if (snap.exists()) {
          setSettings({ ...DEFAULT_APP_SETTINGS, ...(snap.data() as Partial<AppSettings>) });
        }
      },
      () => {
        // Fallback to DEFAULT_APP_SETTINGS if not yet initialized by admin
      }
    );

    return () => {
      unsubUser();
      unsubSettings();
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.email, firebaseUser?.emailVerified]);

  // 3. Subscribe to Tournaments & User Transactions only once logged in and unlocked
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || !sessionUnlocked) return;

    setTournamentsLoading(true);
    const tourneyPath = 'tournaments';
    const tourneyQuery = isAdminUser
      ? query(collection(db, tourneyPath), orderBy('createdAt', 'desc'), limit(40))
      : query(
          collection(db, tourneyPath),
          where('status', 'in', ['upcoming', 'live', 'completed']),
          limit(40)
        );

    const unsubTourneys = onSnapshot(
      tourneyQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Tournament, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setTournaments(list);
        setTournamentsLoading(false);
      },
      (err) => {
        setTournamentsLoading(false);
        handleFirestoreError(err, OperationType.LIST, tourneyPath);
      }
    );

    const txPath = 'transactions';
    const txQuery = query(
      collection(db, txPath),
      where('uid', '==', firebaseUser.uid),
      limit(50)
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WalletTransaction, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, txPath)
    );

    return () => {
      unsubTourneys();
      unsubTx();
    };
  }, [authReady, firebaseUser?.uid, profile?.uid, sessionUnlocked, isAdminUser]);

  const joinedTournamentIds = useMemo(() => {
    const ids = new Set<string>(localJoinedIds);
    transactions.forEach((tx) => {
      if (tx.type === 'entry_fee' && tx.referenceId) {
        ids.add(tx.referenceId);
      }
    });
    return ids;
  }, [transactions, localJoinedIds]);

  const handleLoginSuccess = () => {
    if (firebaseUser) {
      setSessionUnlocked(true);
    }
  };

  const handleSignOut = async () => {
    setSessionUnlocked(false);
    setChangePwdOpen(false);
    await signOut(auth);
  };

  const theme = THEME_TOKENS[settings.accentTheme || 'amber'] || THEME_TOKENS.amber;

  useEffect(() => {
    document.title = `${settings.appName} — Free Fire Esports Arena`;
  }, [settings.appName]);

  const effectiveProfile: UserProfile | null = profile
    ? {
        ...profile,
        role: isAdminUser ? 'admin' : profile.role,
      }
    : null;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0A0D12] text-slate-300 flex items-center justify-center text-sm">
        Loading {settings.appName}...
      </div>
    );
  }

  // Enforce New 2-Step Auth: Must Register first, then Login with PIN before playing!
  if (!firebaseUser || !effectiveProfile || !sessionUnlocked || effectiveProfile.isBanned) {
    return (
      <AuthGate
        lang={lang}
        setLang={setLang}
        firebaseUser={firebaseUser}
        profile={effectiveProfile}
        profileLoading={profileLoading}
        settings={settings}
        onLoginSuccess={handleLoginSuccess}
        onProfileCreated={(created) => setProfile(created)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0D12] text-[#F3F4F6] flex flex-col">
      {/* Top Bar Contract: [Brand title] — [4 nav links] — [1 primary action] */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A0D12]/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setPage('tournaments')}
            className="text-xl font-bold tracking-tight text-white font-display whitespace-nowrap shrink-0"
          >
            {settings.appName}
          </button>

          {/* Zone 2: Concise Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => setPage('tournaments')}
              className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                page === 'tournaments'
                  ? theme.navActive
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.navTournaments}
            </button>
            <button
              type="button"
              onClick={() => setPage('matches')}
              className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                page === 'matches'
                  ? theme.navActive
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.navMyMatches}
            </button>
            <button
              type="button"
              onClick={() => {
                setWalletPrefill(undefined);
                setPage('wallet');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                page === 'wallet'
                  ? theme.navActive
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.navWallet}
            </button>
            {isAdminUser && (
              <button
                type="button"
                onClick={() => setPage('admin')}
                className={`transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                  page === 'admin'
                    ? theme.navActive
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.navAdmin}
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setWalletPrefill(undefined);
                setPage('wallet');
              }}
              className={`hidden sm:inline-flex px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 font-mono ${theme.btn}`}
            >
              ₹{effectiveProfile.walletBalance.toLocaleString('en-IN')} · {t.addCash}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="md:hidden p-2 rounded-lg border border-white/15 text-slate-200"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#111620] px-6 py-4 space-y-2">
            {(
              [
                { id: 'tournaments', label: t.navTournaments },
                { id: 'matches', label: t.navMyMatches },
                { id: 'wallet', label: `${t.navWallet} (₹${effectiveProfile.walletBalance})` },
                ...(isAdminUser ? [{ id: 'admin', label: t.navAdmin }] : []),
              ] as Array<{ id: NavPage; label: string }>
            ).map((navItem) => (
              <button
                key={navItem.id}
                type="button"
                onClick={() => {
                  setPage(navItem.id);
                  setMobileMenuOpen(false);
                }}
                className={`block w-full text-left px-3 py-2 rounded-lg text-sm font-medium ${
                  page === navItem.id ? 'bg-amber-500 text-slate-950' : 'text-slate-200'
                }`}
              >
                {navItem.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Secondary Workspace Toolbar (Language + Player Account + Sign Out) */}
      <div className="border-b border-white/5 bg-[#0E121A]">
        <div className="max-w-7xl mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="text-slate-200 font-semibold">{effectiveProfile.ffIgn}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">UID {effectiveProfile.ffUid}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{effectiveProfile.phone}</span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`https://wa.me/${(() => {
                const d = (settings.supportWhatsapp || settings.paymentPhone).replace(/\D/g, '');
                return d.length === 10 ? `91${d}` : d;
              })()}?text=${encodeURIComponent(
                `Hello ${settings.appName} Support, IGN: ${effectiveProfile.ffIgn} (UID: ${effectiveProfile.ffUid})`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-medium whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp {settings.supportWhatsapp || settings.paymentPhone}
            </a>
            <button
              type="button"
              onClick={() => setChangePwdOpen(true)}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white font-medium whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {t.changePasswordBtn}
            </button>
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="text-slate-300 hover:text-white font-medium whitespace-nowrap"
            >
              {lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-red-400 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t.signOut}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        {page === 'tournaments' && (
          <TournamentArena
            lang={lang}
            profile={effectiveProfile}
            settings={settings}
            tournaments={tournaments}
            tournamentsLoading={tournamentsLoading}
            joinedTournamentIds={joinedTournamentIds}
            onNavigateWallet={(prefill) => {
              setWalletPrefill(prefill);
              setPage('wallet');
            }}
            onJoinSuccess={(id) => {
              setLocalJoinedIds((prev) => new Set(prev).add(id));
            }}
          />
        )}

        {page === 'matches' && (
          <MyMatchesView
            lang={lang}
            profile={effectiveProfile}
            tournaments={tournaments}
            joinedTournamentIds={joinedTournamentIds}
            onGoTournaments={() => setPage('tournaments')}
          />
        )}

        {page === 'wallet' && (
          <WalletView
            lang={lang}
            profile={effectiveProfile}
            settings={settings}
            prefillAmount={walletPrefill}
            transactions={transactions}
          />
        )}

        {page === 'admin' && isAdminUser && (
          <AdminPanel
            lang={lang}
            profile={effectiveProfile}
            settings={settings}
            tournaments={tournaments}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-white/10 bg-[#0A0D12] py-6">
        <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            {settings.appName} · {settings.appTagline || t.appTagline}
          </span>
          <span className="font-mono">
            UPI: {settings.upiId} · Support: {settings.supportWhatsapp || settings.paymentPhone}
          </span>
        </div>
      </footer>

      <ChangePasswordModal
        open={changePwdOpen}
        onClose={() => setChangePwdOpen(false)}
        lang={lang}
        firebaseUser={firebaseUser}
        profile={effectiveProfile}
        settings={settings}
        onPasswordUpdated={(newHash) => {
          setProfile((prev) => (prev ? { ...prev, pinHash: newHash } : prev));
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KhanTournamentApp />
    </ErrorBoundary>
  );
}
