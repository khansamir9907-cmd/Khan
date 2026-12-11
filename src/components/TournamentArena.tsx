import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  Calendar,
  Check,
  Copy,
  KeyRound,
  Lock,
  ShieldAlert,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { COPY, Lang } from '../i18n';
import {
  AppSettings,
  RoomCredentials,
  THEME_TOKENS,
  Tournament,
  TournamentMode,
  TournamentParticipant,
  TournamentStatus,
  UserProfile,
} from '../types';
import { HERO_BANNER_SRC, MapArtwork, TROPHY_SRC } from './MapArtwork';

interface TournamentArenaProps {
  lang: Lang;
  profile: UserProfile;
  settings: AppSettings;
  tournaments: Tournament[];
  tournamentsLoading: boolean;
  joinedTournamentIds: Set<string>;
  onNavigateWallet: (prefillAmount?: number) => void;
  onJoinSuccess: (tournamentId: string) => void;
}

export const TournamentArena: React.FC<TournamentArenaProps> = ({
  lang,
  profile,
  settings,
  tournaments,
  tournamentsLoading,
  joinedTournamentIds,
  onNavigateWallet,
  onJoinSuccess,
}) => {
  const t = COPY[lang];
  const [statusFilter, setStatusFilter] = useState<'all' | TournamentStatus>('all');
  const [modeFilter, setModeFilter] = useState<'all' | TournamentMode>('all');
  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);
  const [participants, setParticipants] = useState<TournamentParticipant[]>([]);
  const [roomCreds, setRoomCreds] = useState<RoomCredentials | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const visibleTournaments = tournaments.filter((item) => {
    if (item.status === 'cancelled') return false;
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (modeFilter !== 'all' && item.mode !== modeFilter) return false;
    return true;
  });

  const activeCount = tournaments.filter(
    (item) => item.status === 'upcoming' || item.status === 'live'
  ).length;
  const totalPrizePool = tournaments
    .filter((item) => item.status === 'upcoming' || item.status === 'live')
    .reduce((sum, item) => sum + item.prizePool, 0);

  useEffect(() => {
    if (!selectedTournament) {
      setParticipants([]);
      setRoomCreds(null);
      setActionError('');
      return;
    }

    let cancelled = false;
    const loadDetails = async () => {
      setDetailLoading(true);
      setActionError('');
      const partPath = `tournaments/${selectedTournament.id}/participants`;
      try {
        const partQuery = query(
          collection(db, 'tournaments', selectedTournament.id, 'participants'),
          orderBy('slotNumber', 'asc'),
          limit(100)
        );
        const snap = await getDocs(partQuery);
        if (!cancelled) {
          const rows = snap.docs.map((d) => d.data() as TournamentParticipant);
          setParticipants(rows);

          const isParticipant =
            rows.some((r) => r.uid === profile.uid) ||
            joinedTournamentIds.has(selectedTournament.id);

          if ((isParticipant || profile.role === 'admin') && selectedTournament.roomPublished) {
            try {
              const roomSnap = await getDoc(
                doc(db, 'tournaments', selectedTournament.id, 'room_info', 'credentials')
              );
              if (!cancelled && roomSnap.exists()) {
                setRoomCreds(roomSnap.data() as RoomCredentials);
              }
            } catch {
              // Room creds may not be published yet or user is not participant
            }
          } else {
            setRoomCreds(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          handleFirestoreError(err, OperationType.LIST, partPath);
        }
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    };

    loadDetails();
    return () => {
      cancelled = true;
    };
  }, [selectedTournament, profile.uid, profile.role, joinedTournamentIds]);

  const handleCopy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const handleJoinTournament = async (item: Tournament) => {
    setActionError('');
    if (settings.maintenanceMode && profile.role !== 'admin') {
      setActionError(
        lang === 'bn'
          ? 'অ্যাপ মেইনটেন্যান্স মোডে আছে। কিছুক্ষণ পর চেষ্টা করুন।'
          : 'App is currently in maintenance mode. Please try again shortly.'
      );
      return;
    }
    if (profile.isBanned) {
      setActionError(
        lang === 'bn' ? 'আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে।' : 'Your account is suspended.'
      );
      return;
    }
    if (item.status !== 'upcoming') {
      setActionError(
        lang === 'bn' ? 'এই ম্যাচের রেজিস্ট্রেশন বন্ধ হয়ে গেছে।' : 'Registration is closed for this match.'
      );
      return;
    }
    if (item.filledSlots >= item.maxSlots) {
      setActionError(t.matchFull);
      return;
    }
    if (profile.walletBalance < item.entryFee) {
      const needed = Math.max(settings.minDeposit, item.entryFee - profile.walletBalance);
      onNavigateWallet(needed);
      return;
    }

    setJoining(true);
    try {
      const batch = writeBatch(db);
      const participantRef = doc(db, 'tournaments', item.id, 'participants', profile.uid);
      const tournamentRef = doc(db, 'tournaments', item.id);
      const userRef = doc(db, 'users', profile.uid);
      const txId = `entry_${item.id}_${profile.uid}_${Date.now()}`;
      const txRef = doc(db, 'transactions', txId);

      batch.set(participantRef, {
        uid: profile.uid,
        tournamentId: item.id,
        ffIgn: profile.ffIgn,
        ffUid: profile.ffUid,
        slotNumber: item.filledSlots + 1,
        entryFeePaid: item.entryFee,
        kills: 0,
        rank: 0,
        prizeWon: 0,
        status: 'joined',
        joinedAt: serverTimestamp(),
      });

      batch.update(tournamentRef, {
        filledSlots: item.filledSlots + 1,
        updatedAt: serverTimestamp(),
      });

      batch.update(userRef, {
        walletBalance: profile.walletBalance - item.entryFee,
        matchesPlayed: profile.matchesPlayed + 1,
        lastJoinedTournamentId: item.id,
        updatedAt: serverTimestamp(),
      });

      batch.set(txRef, {
        uid: profile.uid,
        type: 'entry_fee',
        amount: item.entryFee,
        description: `Entry: ${item.title} (${item.mode})`.slice(0, 160),
        referenceId: item.id,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      onJoinSuccess(item.id);
      setSelectedTournament({ ...item, filledSlots: item.filledSlots + 1 });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to join tournament. Please try again.'
      );
    } finally {
      setJoining(false);
    }
  };

  const isSelectedJoined = selectedTournament
    ? joinedTournamentIds.has(selectedTournament.id) ||
      participants.some((p) => p.uid === profile.uid)
    : false;

  const theme = THEME_TOKENS[settings.accentTheme || 'amber'] || THEME_TOKENS.amber;
  const showHero = settings.showHeroBanner !== false;

  return (
    <div className="space-y-8">
      {/* Live Announcement Strip */}
      {settings.announcement && (
        <div className={`bg-[#111620] border ${theme.border} rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4`}>
          <p className="text-sm text-slate-100 leading-relaxed">{settings.announcement}</p>
          <div className={`text-xs font-mono shrink-0 ${theme.text}`}>
            UPI: {settings.upiId} · {settings.supportWhatsapp || settings.paymentPhone}
          </div>
        </div>
      )}

      {/* Hero Spotlight Banner (Toggleable by Admin) */}
      {showHero && (
        <section className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#111620]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-6 relative z-10">
              <div className="space-y-3">
                <div className={`text-xs font-medium ${theme.text}`}>
                  <span>{settings.appName}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{profile.ffIgn}</span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight text-balance">
                  {settings.heroTitle || t.heroTitle}
                </h1>
                <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                  {settings.heroSubtitle || t.heroSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateWallet()}
                  className={`px-5 py-2.5 rounded-lg font-semibold text-sm transition-colors whitespace-nowrap ${theme.btn}`}
                >
                  {t.addCash} (₹)
                </button>
                <span className="text-xs text-slate-400 font-mono">
                  {lang === 'bn' ? 'সাপোর্ট:' : 'Support:'} {settings.supportWhatsapp || settings.paymentPhone}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-[260px]">
              <img
                src={HERO_BANNER_SRC}
                alt="Free Fire Custom Room Arena"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#111620] via-[#111620]/40 to-transparent lg:block hidden" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#111620] via-transparent to-transparent lg:hidden" />
            </div>
          </div>
        </section>
      )}

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111620] border border-white/10 rounded-xl p-5">
          <div className="text-xs text-slate-400">{t.kpiActive}</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {activeCount}
          </div>
        </div>
        <div className="bg-[#111620] border border-white/10 rounded-xl p-5">
          <div className="text-xs text-slate-400">{t.kpiPrizePool}</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-400">
            ₹{totalPrizePool.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-[#111620] border border-white/10 rounded-xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-400">{t.kpiWallet}</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-400">
              ₹{profile.walletBalance.toLocaleString('en-IN')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateWallet()}
            aria-label={t.addCash}
            className="p-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-amber-400 transition-colors shrink-0"
          >
            <Wallet className="w-4 h-4" />
          </button>
        </div>
        <div className="bg-[#111620] border border-white/10 rounded-xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-400">{t.kpiWins}</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
              {profile.totalWins}
            </div>
          </div>
          <img
            src={TROPHY_SRC}
            alt="Championship Trophy"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0"
          />
        </div>
      </section>

      {/* Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-1 p-1 bg-[#111620] border border-white/10 rounded-lg overflow-x-auto">
          {(['all', 'upcoming', 'live', 'completed'] as const).map((tabId) => {
            const label =
              tabId === 'all'
                ? t.filterAll
                : tabId === 'upcoming'
                ? t.filterUpcoming
                : tabId === 'live'
                ? t.filterLive
                : t.filterCompleted;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setStatusFilter(tabId)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tabId ? theme.btn : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111620] border border-white/10 rounded-lg overflow-x-auto">
          {(['all', 'Solo', 'Duo', 'Squad', 'Clash Squad'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setModeFilter(mode)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                modeFilter === mode
                  ? `bg-[#171E2B] ${theme.text} border ${theme.border}`
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {mode === 'all' ? (lang === 'bn' ? 'সব মোড' : 'All Modes') : mode}
            </button>
          ))}
        </div>
      </section>

      {/* Tournaments Grid */}
      {tournamentsLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-[360px] rounded-xl bg-[#111620] border border-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : visibleTournaments.length === 0 ? (
        <div className="bg-[#111620] border border-white/10 rounded-xl p-12 text-center space-y-3">
          <Trophy className="w-8 h-8 text-slate-500 mx-auto" />
          <h3 className="text-lg font-semibold text-white">
            {lang === 'bn' ? 'কোনো টুর্নামেন্ট পাওয়া যায়নি' : 'No tournaments match this filter'}
          </h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {lang === 'bn'
              ? 'অ্যাডমিন নতুন কাস্টম ম্যাচ যোগ করলে এখানে দেখা যাবে।'
              : 'New Free Fire custom rooms published by the admin will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleTournaments.map((item) => {
            const isJoined = joinedTournamentIds.has(item.id);
            const isFull = item.filledSlots >= item.maxSlots;
            const slotPercent = Math.min(100, Math.round((item.filledSlots / item.maxSlots) * 100));

            return (
              <article
                key={item.id}
                onClick={() => setSelectedTournament(item)}
                className="group cursor-pointer bg-[#111620] border border-white/10 hover:border-amber-500/40 rounded-xl overflow-hidden flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="relative h-44">
                    <MapArtwork map={item.map} title={item.title} className="w-full h-full" />
                  </div>

                  <div className="p-5 space-y-4">
                    <div>
                      <div className="text-xs text-slate-400 flex items-center gap-1.5">
                        <span>{item.mode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.map}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.status === 'live'
                              ? 'text-emerald-400 font-semibold'
                              : item.status === 'upcoming'
                              ? 'text-amber-400 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {item.status.toUpperCase()}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-lg font-bold text-white leading-snug line-clamp-1">
                        {item.title}
                      </h3>
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/10 text-sm">
                      <div>
                        <div className="text-[11px] text-slate-400">{t.prizePool}</div>
                        <div className="font-mono font-bold tabular-nums text-amber-400">
                          ₹{item.prizePool}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">{t.perKill}</div>
                        <div className="font-mono font-semibold tabular-nums text-white">
                          ₹{item.perKill}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">{t.entryFee}</div>
                        <div className="font-mono font-semibold tabular-nums text-emerald-400">
                          {item.entryFee === 0 ? t.freeEntry : `₹${item.entryFee}`}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          {item.startTime}
                        </span>
                        <span className="font-mono tabular-nums text-slate-300">
                          {item.filledSlots}/{item.maxSlots} {t.slots}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#0A0D12] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${theme.progress}`}
                          style={{ width: `${slotPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedTournament(item);
                    }}
                    className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      isJoined
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                        : isFull || item.status !== 'upcoming'
                        ? 'bg-[#171E2B] text-slate-300 hover:bg-white/10'
                        : theme.btn
                    }`}
                  >
                    {isJoined
                      ? item.roomPublished
                        ? t.viewRoomBtn
                        : t.joinedBadge
                      : isFull
                      ? t.matchFull
                      : item.status === 'upcoming'
                      ? t.joinMatch
                      : lang === 'bn'
                      ? 'বিস্তারিত দেখুন'
                      : 'View Details'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Tournament Detail Modal */}
      {selectedTournament && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedTournament(null)}
        >
          <div
            className="bg-[#111620] border border-white/15 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-44">
              <MapArtwork
                map={selectedTournament.map}
                title={selectedTournament.title}
                className="w-full h-full"
              />
              <button
                type="button"
                onClick={() => setSelectedTournament(null)}
                aria-label="Close"
                className="absolute top-4 right-4 p-2 rounded-lg bg-[#0A0D12]/80 text-white hover:bg-[#0A0D12]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 sm:p-7 space-y-6">
              <div>
                <div className="text-xs text-slate-400 flex items-center gap-2">
                  <span>{selectedTournament.mode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedTournament.map}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedTournament.startTime}</span>
                </div>
                <h2 className="mt-1 text-2xl font-bold text-white">{selectedTournament.title}</h2>
              </div>

              {actionError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Key Figures */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-white/10">
                <div>
                  <div className="text-xs text-slate-400">{t.prizePool}</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-400">
                    ₹{selectedTournament.prizePool}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t.perKill}</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                    ₹{selectedTournament.perKill}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t.entryFee}</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-400">
                    {selectedTournament.entryFee === 0
                      ? t.freeEntry
                      : `₹${selectedTournament.entryFee}`}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t.slots}</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                    {selectedTournament.filledSlots}/{selectedTournament.maxSlots}
                  </div>
                </div>
              </div>

              {/* Room ID & Password Box (Protected for Joined Players & Admin) */}
              <div className="p-4 rounded-xl bg-[#0A0D12] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <KeyRound className="w-4 h-4 text-amber-400" />
                    {lang === 'bn' ? 'কাস্টম রুম আইডি ও পাসওয়ার্ড' : 'Custom Room Credentials'}
                  </div>
                  {!isSelectedJoined && profile.role !== 'admin' && (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <Lock className="w-3.5 h-3.5" />
                      {lang === 'bn' ? 'শুধু জয়েন করা প্লেয়ারদের জন্য' : 'Joined players only'}
                    </span>
                  )}
                </div>

                {isSelectedJoined || profile.role === 'admin' ? (
                  roomCreds ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-lg bg-[#111620] border border-white/10 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-slate-400">Room ID</div>
                          <div className="font-mono font-bold text-white">{roomCreds.roomId}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(roomCreds.roomId, 'roomId')}
                          className="p-2 rounded-md hover:bg-white/10 text-amber-400"
                        >
                          {copiedField === 'roomId' ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <div className="p-3 rounded-lg bg-[#111620] border border-white/10 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-slate-400">Password</div>
                          <div className="font-mono font-bold text-amber-400">
                            {roomCreds.roomPassword}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(roomCreds.roomPassword, 'roomPass')}
                          className="p-2 rounded-md hover:bg-white/10 text-amber-400"
                        >
                          {copiedField === 'roomPass' ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {roomCreds.roomNote && (
                        <p className="sm:col-span-2 text-xs text-slate-300">{roomCreds.roomNote}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      {lang === 'bn'
                        ? 'ম্যাচ শুরুর ১০–১৫ মিনিট আগে অ্যাডমিন এখানে রুম আইডি ও পাসওয়ার্ড প্রকাশ করবেন।'
                        : 'Admin will publish Room ID & Password here 10–15 minutes before match start.'}
                    </p>
                  )
                ) : (
                  <p className="text-xs text-slate-400">
                    {lang === 'bn'
                      ? 'ম্যাচে জয়েন করলে আপনি রুম আইডি এবং পাসওয়ার্ড দেখতে পারবেন।'
                      : 'Join this tournament to unlock the Custom Room ID and Password.'}
                  </p>
                )}
              </div>

              {/* Rules */}
              {selectedTournament.rules && (
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-white">
                    {lang === 'bn' ? 'ম্যাচের নিয়মাবলি' : 'Match Rules'}
                  </h4>
                  <p className="text-sm text-slate-300 whitespace-pre-line leading-relaxed">
                    {selectedTournament.rules}
                  </p>
                </div>
              )}

              {/* Participants Roster */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-white inline-flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-400" />
                    {lang === 'bn' ? 'অংশগ্রহণকারী প্লেয়ার' : 'Joined Players'} ({participants.length})
                  </h4>
                  {selectedTournament.winnerIgn && (
                    <span className="text-xs font-semibold text-amber-400">
                      Winner: {selectedTournament.winnerIgn}
                    </span>
                  )}
                </div>

                {detailLoading ? (
                  <div className="text-xs text-slate-400 py-4">Loading roster...</div>
                ) : participants.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3">
                    {lang === 'bn' ? 'এখনো কেউ জয়েন করেনি। প্রথম স্লট নিন!' : 'No players joined yet. Claim slot #1!'}
                  </div>
                ) : (
                  <div className="border border-white/10 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#0A0D12] text-slate-400">
                        <tr>
                          <th className="px-3.5 py-2.5 font-medium">#</th>
                          <th className="px-3.5 py-2.5 font-medium">FF IGN</th>
                          <th className="px-3.5 py-2.5 font-medium">FF UID</th>
                          <th className="px-3.5 py-2.5 font-medium text-right">Kills</th>
                          <th className="px-3.5 py-2.5 font-medium text-right">Prize</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {participants.map((p) => (
                          <tr key={p.uid} className="hover:bg-white/[0.02]">
                            <td className="px-3.5 py-2.5 font-mono text-slate-400">{p.slotNumber}</td>
                            <td className="px-3.5 py-2.5 font-medium text-white">
                              {p.ffIgn}
                              {p.uid === profile.uid ? ' (You)' : ''}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-slate-400">{p.ffUid}</td>
                            <td className="px-3.5 py-2.5 font-mono text-right text-slate-200">
                              {p.kills}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-right text-amber-400">
                              ₹{p.prizeWon}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Action Footer */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-white/10">
                <div className="text-xs text-slate-400">
                  {lang === 'bn' ? 'আপনার ওয়ালেট:' : 'Your Wallet:'}{' '}
                  <span className="font-mono font-bold text-emerald-400">
                    ₹{profile.walletBalance}
                  </span>
                </div>

                {!isSelectedJoined && selectedTournament.status === 'upcoming' && (
                  <button
                    type="button"
                    disabled={joining || selectedTournament.filledSlots >= selectedTournament.maxSlots}
                    onClick={() => handleJoinTournament(selectedTournament)}
                    className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
                  >
                    {joining
                      ? lang === 'bn'
                        ? 'জয়েন হচ্ছে...'
                        : 'Joining...'
                      : selectedTournament.filledSlots >= selectedTournament.maxSlots
                      ? t.matchFull
                      : profile.walletBalance < selectedTournament.entryFee
                      ? lang === 'bn'
                        ? `টাকা যোগ করুন (দরকার ₹${selectedTournament.entryFee})`
                        : `Add ₹${selectedTournament.entryFee - profile.walletBalance} to Join`
                      : lang === 'bn'
                      ? `জয়েন করুন (₹${selectedTournament.entryFee})`
                      : `Confirm Join (₹${selectedTournament.entryFee})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
