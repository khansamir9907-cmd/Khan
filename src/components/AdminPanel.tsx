import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Ban,
  Check,
  CheckCircle2,
  KeyRound,
  Plus,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wallet,
  X,
  AlertCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { COPY, Lang } from '../i18n';
import {
  AccentTheme,
  AppSettings,
  DEFAULT_APP_SETTINGS,
  DepositRequest,
  FIELD_LIMITS,
  RoomCredentials,
  THEME_TOKENS,
  Tournament,
  TournamentMap,
  TournamentMode,
  TournamentParticipant,
  TournamentPerspective,
  TournamentStatus,
  UserProfile,
  WithdrawalRequest,
} from '../types';

interface AdminPanelProps {
  lang: Lang;
  profile: UserProfile;
  settings: AppSettings;
  tournaments: Tournament[];
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  lang,
  profile,
  settings,
  tournaments,
}) => {
  const t = COPY[lang];
  const [subTab, setSubTab] = useState<
    'tournaments' | 'deposits' | 'withdrawals' | 'players' | 'settings'
  >('tournaments');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Tournament Form
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<TournamentMode>('Solo');
  const [map, setMap] = useState<TournamentMap>('Bermuda');
  const [perspective, setPerspective] = useState<TournamentPerspective>('Battle Royale');
  const [entryFee, setEntryFee] = useState('20');
  const [prizePool, setPrizePool] = useState('500');
  const [perKill, setPerKill] = useState('10');
  const [maxSlots, setMaxSlots] = useState('48');
  const [startTime, setStartTime] = useState('Today, 9:00 PM IST');
  const [rules, setRules] = useState(
    settings.defaultRules || DEFAULT_APP_SETTINGS.defaultRules || ''
  );
  const [creatingTourney, setCreatingTourney] = useState(false);

  // Manage Selected Tournament (Room ID + Edit Details + Participants + Payout)
  const [managingTourney, setManagingTourney] = useState<Tournament | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editEntryFee, setEditEntryFee] = useState('0');
  const [editPrizePool, setEditPrizePool] = useState('0');
  const [editPerKill, setEditPerKill] = useState('0');
  const [editMaxSlots, setEditMaxSlots] = useState('48');
  const [editStartTime, setEditStartTime] = useState('');
  const [editRules, setEditRules] = useState('');
  const [savingTourneyEdit, setSavingTourneyEdit] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [roomNote, setRoomNote] = useState('');
  const [tourneyParticipants, setTourneyParticipants] = useState<TournamentParticipant[]>([]);
  const [savingRoom, setSavingRoom] = useState(false);

  // Deposits, Withdrawals, Players
  const [allDeposits, setAllDeposits] = useState<DepositRequest[]>([]);
  const [depositSearch, setDepositSearch] = useState('');
  const [depositStatusFilter, setDepositStatusFilter] = useState<'all' | 'pending'>('all');
  const [allWithdrawals, setAllWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [allPlayers, setAllPlayers] = useState<UserProfile[]>([]);
  const [adminUids, setAdminUids] = useState<Set<string>>(new Set());

  // Global App & Theme Customisation Form
  const [cfgAppName, setCfgAppName] = useState(settings.appName);
  const [cfgAppTagline, setCfgAppTagline] = useState(
    settings.appTagline || DEFAULT_APP_SETTINGS.appTagline || ''
  );
  const [cfgHeroTitle, setCfgHeroTitle] = useState(
    settings.heroTitle || DEFAULT_APP_SETTINGS.heroTitle || ''
  );
  const [cfgHeroSubtitle, setCfgHeroSubtitle] = useState(
    settings.heroSubtitle || DEFAULT_APP_SETTINGS.heroSubtitle || ''
  );
  const [cfgAccentTheme, setCfgAccentTheme] = useState<AccentTheme>(
    settings.accentTheme || 'amber'
  );
  const [cfgShowHeroBanner, setCfgShowHeroBanner] = useState(
    settings.showHeroBanner !== false
  );
  const [cfgUpiId, setCfgUpiId] = useState(settings.upiId);
  const [cfgPhone, setCfgPhone] = useState(settings.paymentPhone);
  const [cfgSupportWhatsapp, setCfgSupportWhatsapp] = useState(
    settings.supportWhatsapp || settings.paymentPhone
  );
  const [cfgAnnouncement, setCfgAnnouncement] = useState(settings.announcement);
  const [cfgDefaultRules, setCfgDefaultRules] = useState(
    settings.defaultRules || DEFAULT_APP_SETTINGS.defaultRules || ''
  );
  const [cfgMinDep, setCfgMinDep] = useState(String(settings.minDeposit));
  const [cfgMinWd, setCfgMinWd] = useState(String(settings.minWithdraw));
  const [cfgRegistrationEnabled, setCfgRegistrationEnabled] = useState(
    settings.registrationEnabled !== false
  );
  const [cfgMaintenance, setCfgMaintenance] = useState(settings.maintenanceMode);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setCfgAppName(settings.appName);
    setCfgAppTagline(settings.appTagline || DEFAULT_APP_SETTINGS.appTagline || '');
    setCfgHeroTitle(settings.heroTitle || DEFAULT_APP_SETTINGS.heroTitle || '');
    setCfgHeroSubtitle(settings.heroSubtitle || DEFAULT_APP_SETTINGS.heroSubtitle || '');
    setCfgAccentTheme(settings.accentTheme || 'amber');
    setCfgShowHeroBanner(settings.showHeroBanner !== false);
    setCfgUpiId(settings.upiId);
    setCfgPhone(settings.paymentPhone);
    setCfgSupportWhatsapp(settings.supportWhatsapp || settings.paymentPhone);
    setCfgAnnouncement(settings.announcement);
    setCfgDefaultRules(settings.defaultRules || DEFAULT_APP_SETTINGS.defaultRules || '');
    setCfgMinDep(String(settings.minDeposit));
    setCfgMinWd(String(settings.minWithdraw));
    setCfgRegistrationEnabled(settings.registrationEnabled !== false);
    setCfgMaintenance(settings.maintenanceMode);
  }, [settings]);

  useEffect(() => {
    const unsubDep = onSnapshot(
      query(collection(db, 'deposits'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        setAllDeposits(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DepositRequest, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'deposits')
    );

    const unsubWd = onSnapshot(
      query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        setAllWithdrawals(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawals')
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(80)),
      (snap) => {
        setAllPlayers(snap.docs.map((d) => d.data() as UserProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubAdmins = onSnapshot(
      query(collection(db, 'admins'), limit(50)),
      (snap) => {
        setAdminUids(new Set(snap.docs.map((d) => d.id)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
    );

    return () => {
      unsubDep();
      unsubWd();
      unsubUsers();
      unsubAdmins();
    };
  }, []);

  const openManageTournament = async (item: Tournament) => {
    setManagingTourney(item);
    setEditTitle(item.title);
    setEditEntryFee(String(item.entryFee));
    setEditPrizePool(String(item.prizePool));
    setEditPerKill(String(item.perKill));
    setEditMaxSlots(String(item.maxSlots));
    setEditStartTime(item.startTime);
    setEditRules(item.rules);
    setRoomId('');
    setRoomPassword('');
    setRoomNote('');
    setFeedback(null);
    try {
      const [roomSnap, partSnap] = await Promise.all([
        getDoc(doc(db, 'tournaments', item.id, 'room_info', 'credentials')),
        getDocs(
          query(
            collection(db, 'tournaments', item.id, 'participants'),
            orderBy('slotNumber', 'asc'),
            limit(100)
          )
        ),
      ]);
      if (roomSnap.exists()) {
        const creds = roomSnap.data() as RoomCredentials;
        setRoomId(creds.roomId);
        setRoomPassword(creds.roomPassword);
        setRoomNote(creds.roomNote);
      }
      setTourneyParticipants(partSnap.docs.map((d) => d.data() as TournamentParticipant));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `tournaments/${item.id}`);
    }
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanTitle = title.trim();
    if (cleanTitle.length < 3 || cleanTitle.length > FIELD_LIMITS.TITLE_MAX) {
      setFeedback({ type: 'err', text: 'Title must be 3–80 characters.' });
      return;
    }

    setCreatingTourney(true);
    const newId = `tourney_${Date.now()}`;
    try {
      await setDoc(doc(db, 'tournaments', newId), {
        title: cleanTitle,
        mode,
        map,
        perspective,
        entryFee: Math.max(0, Number(entryFee) || 0),
        prizePool: Math.max(0, Number(prizePool) || 0),
        perKill: Math.max(0, Number(perKill) || 0),
        maxSlots: Math.min(100, Math.max(2, Number(maxSlots) || 48)),
        filledSlots: 0,
        startTime: startTime.trim() || 'Tonight, 9:00 PM',
        status: 'upcoming',
        rules: rules.trim().slice(0, FIELD_LIMITS.RULES_MAX),
        roomPublished: false,
        winnerIgn: '',
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setFeedback({
        type: 'ok',
        text: lang === 'bn' ? 'নতুন টুর্নামেন্ট তৈরি হয়েছে!' : 'New tournament published!',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `tournaments/${newId}`);
    } finally {
      setCreatingTourney(false);
    }
  };

  const handleLoadSampleTournaments = async () => {
    setFeedback(null);
    const samples: Array<{
      title: string;
      mode: TournamentMode;
      map: TournamentMap;
      perspective: TournamentPerspective;
      entryFee: number;
      prizePool: number;
      perKill: number;
      maxSlots: number;
      startTime: string;
    }> = [
      {
        title: 'Khan Evening Bermuda Solo Cup',
        mode: 'Solo',
        map: 'Bermuda',
        perspective: 'Battle Royale',
        entryFee: 20,
        prizePool: 750,
        perKill: 10,
        maxSlots: 48,
        startTime: 'Today, 8:30 PM IST',
      },
      {
        title: 'Purgatory Squad Championship',
        mode: 'Squad',
        map: 'Purgatory',
        perspective: 'Battle Royale',
        entryFee: 50,
        prizePool: 2000,
        perKill: 25,
        maxSlots: 48,
        startTime: 'Today, 10:00 PM IST',
      },
      {
        title: 'Kalahari Clash Squad 4v4 Showdown',
        mode: 'Clash Squad',
        map: 'Kalahari',
        perspective: 'Clash Squad',
        entryFee: 30,
        prizePool: 500,
        perKill: 15,
        maxSlots: 8,
        startTime: 'Tomorrow, 7:00 PM IST',
      },
    ];

    try {
      const batch = writeBatch(db);
      samples.forEach((s, idx) => {
        const id = `sample_${Date.now()}_${idx}`;
        batch.set(doc(db, 'tournaments', id), {
          ...s,
          filledSlots: 0,
          status: 'upcoming',
          rules: 'Fair play only. No hacks or emulator. Room ID appears 10 mins before start.',
          roomPublished: false,
          winnerIgn: '',
          createdBy: profile.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      setFeedback({
        type: 'ok',
        text: lang === 'bn' ? '৩টি স্যাম্পল টুর্নামেন্ট যোগ হয়েছে!' : '3 sample tournaments created!',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tournaments');
    }
  };

  const handleSaveRoomCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingTourney) return;
    if (roomId.trim().length < 2 || roomPassword.trim().length < 1) {
      setFeedback({ type: 'err', text: 'Room ID and Password are required.' });
      return;
    }
    setSavingRoom(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'tournaments', managingTourney.id, 'room_info', 'credentials'), {
        roomId: roomId.trim().slice(0, 40),
        roomPassword: roomPassword.trim().slice(0, 40),
        roomNote: roomNote.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'tournaments', managingTourney.id), {
        roomPublished: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setManagingTourney({ ...managingTourney, roomPublished: true });
      setFeedback({
        type: 'ok',
        text:
          lang === 'bn'
            ? 'রুম আইডি ও পাসওয়ার্ড জয়েন করা প্লেয়ারদের জন্য প্রকাশিত হয়েছে!'
            : 'Room ID & Password published to joined players!',
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `tournaments/${managingTourney.id}/room_info/credentials`
      );
    } finally {
      setSavingRoom(false);
    }
  };

  const handleUpdateTournamentStatus = async (tourneyId: string, status: TournamentStatus) => {
    try {
      await updateDoc(doc(db, 'tournaments', tourneyId), {
        status,
        updatedAt: serverTimestamp(),
      });
      if (managingTourney && managingTourney.id === tourneyId) {
        setManagingTourney({ ...managingTourney, status });
      }
      setFeedback({ type: 'ok', text: `Tournament status updated to ${status}.` });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tourneyId}`);
    }
  };

  const handleDeleteTournament = async (tourneyId: string) => {
    try {
      await deleteDoc(doc(db, 'tournaments', tourneyId));
      if (managingTourney?.id === tourneyId) setManagingTourney(null);
      setFeedback({ type: 'ok', text: 'Tournament deleted.' });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tournaments/${tourneyId}`);
    }
  };

  const handleAwardParticipant = async (
    participant: TournamentParticipant,
    killsInput: number,
    rankInput: number,
    prizeAmount: number,
    markWinner: boolean
  ) => {
    if (!managingTourney) return;
    try {
      const batch = writeBatch(db);
      const partRef = doc(
        db,
        'tournaments',
        managingTourney.id,
        'participants',
        participant.uid
      );
      batch.update(partRef, {
        kills: killsInput,
        rank: rankInput,
        prizeWon: participant.prizeWon + prizeAmount,
        status: markWinner ? 'winner' : 'played',
      });

      if (prizeAmount > 0 || killsInput > 0 || markWinner) {
        const userRef = doc(db, 'users', participant.uid);
        batch.update(userRef, {
          walletBalance: increment(prizeAmount),
          totalKills: increment(Math.max(0, killsInput - participant.kills)),
          totalWins: increment(markWinner && participant.status !== 'winner' ? 1 : 0),
          updatedAt: serverTimestamp(),
        });
      }

      if (prizeAmount > 0) {
        const txId = `prize_${managingTourney.id}_${participant.uid}_${Date.now()}`;
        batch.set(doc(db, 'transactions', txId), {
          uid: participant.uid,
          type: 'prize_win',
          amount: prizeAmount,
          description: `Prize: ${managingTourney.title} (Rank #${rankInput || 1})`.slice(0, 160),
          referenceId: managingTourney.id,
          createdAt: serverTimestamp(),
        });
      }

      if (markWinner) {
        batch.update(doc(db, 'tournaments', managingTourney.id), {
          winnerIgn: participant.ffIgn,
          status: 'completed',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setTourneyParticipants((prev) =>
        prev.map((p) =>
          p.uid === participant.uid
            ? {
                ...p,
                kills: killsInput,
                rank: rankInput,
                prizeWon: p.prizeWon + prizeAmount,
                status: markWinner ? 'winner' : 'played',
              }
            : p
        )
      );
      setFeedback({
        type: 'ok',
        text: `Updated ${participant.ffIgn} (₹${prizeAmount} credited).`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `tournaments/${managingTourney.id}`);
    }
  };

  const handleDepositDecision = async (dep: DepositRequest, decision: 'approved' | 'rejected') => {
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'deposits', dep.id), {
        status: decision,
        adminNote: decision === 'approved' ? 'Verified by Admin' : 'Invalid or unverified UTR',
        updatedAt: serverTimestamp(),
      });

      if (decision === 'approved') {
        batch.update(doc(db, 'users', dep.uid), {
          walletBalance: increment(dep.amount),
          updatedAt: serverTimestamp(),
        });

        const txId = `dep_${dep.id}_${Date.now()}`;
        batch.set(doc(db, 'transactions', txId), {
          uid: dep.uid,
          type: 'deposit',
          amount: dep.amount,
          description: `UPI Deposit Approved (UTR: ${dep.utrNumber})`.slice(0, 160),
          referenceId: dep.id,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setFeedback({
        type: 'ok',
        text:
          decision === 'approved'
            ? `Approved ₹${dep.amount} for ${dep.ffIgn}!`
            : `Rejected deposit ${dep.utrNumber}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `deposits/${dep.id}`);
    }
  };

  const handleWithdrawalDecision = async (
    wd: WithdrawalRequest,
    decision: 'paid' | 'rejected'
  ) => {
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'withdrawals', wd.id), {
        status: decision,
        adminNote: decision === 'paid' ? 'Paid via UPI' : 'Rejected & refunded',
        updatedAt: serverTimestamp(),
      });

      if (decision === 'rejected') {
        batch.update(doc(db, 'users', wd.uid), {
          walletBalance: increment(wd.amount),
          updatedAt: serverTimestamp(),
        });
        const txId = `ref_${wd.id}_${Date.now()}`;
        batch.set(doc(db, 'transactions', txId), {
          uid: wd.uid,
          type: 'refund',
          amount: wd.amount,
          description: `Withdrawal Refunded (${wd.payoutUpi})`.slice(0, 160),
          referenceId: wd.id,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setFeedback({
        type: 'ok',
        text:
          decision === 'paid'
            ? `Marked ₹${wd.amount} withdrawal as Paid for ${wd.ffIgn}.`
            : `Rejected withdrawal and refunded ₹${wd.amount} to ${wd.ffIgn}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `withdrawals/${wd.id}`);
    }
  };

  const handleAdjustPlayerWallet = async (player: UserProfile, delta: number) => {
    if (player.walletBalance + delta < 0) {
      setFeedback({ type: 'err', text: 'Wallet cannot go below ₹0.' });
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', player.uid), {
        walletBalance: increment(delta),
        updatedAt: serverTimestamp(),
      });
      const txId = `adj_${player.uid.slice(0, 8)}_${Date.now()}`;
      batch.set(doc(db, 'transactions', txId), {
        uid: player.uid,
        type: 'admin_adjustment',
        amount: Math.abs(delta),
        description: `Admin adjustment (${delta >= 0 ? '+' : '-'}₹${Math.abs(delta)})`,
        referenceId: profile.uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setFeedback({
        type: 'ok',
        text: `Adjusted ${player.ffIgn} wallet by ${delta >= 0 ? '+' : ''}₹${delta}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${player.uid}`);
    }
  };

  const handleToggleBan = async (player: UserProfile) => {
    try {
      await updateDoc(doc(db, 'users', player.uid), {
        isBanned: !player.isBanned,
        updatedAt: serverTimestamp(),
      });
      setFeedback({
        type: 'ok',
        text: `${player.ffIgn} is now ${!player.isBanned ? 'banned' : 'unbanned'}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${player.uid}`);
    }
  };

  const handleToggleCoAdmin = async (player: UserProfile) => {
    const isCurrentlyAdmin = adminUids.has(player.uid);
    try {
      const batch = writeBatch(db);
      if (isCurrentlyAdmin) {
        batch.delete(doc(db, 'admins', player.uid));
        batch.update(doc(db, 'users', player.uid), {
          role: 'player',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'admins', player.uid), {
          uid: player.uid,
          email: player.email,
          addedBy: profile.uid,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', player.uid), {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setFeedback({
        type: 'ok',
        text: `${player.ffIgn} ${isCurrentlyAdmin ? 'removed from' : 'promoted to'} Co-Admin.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${player.uid}`);
    }
  };

  const handleSaveTournamentEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingTourney) return;
    const cleanTitle = editTitle.trim();
    if (cleanTitle.length < 3 || cleanTitle.length > FIELD_LIMITS.TITLE_MAX) {
      setFeedback({ type: 'err', text: 'Title must be 3–80 characters.' });
      return;
    }
    const nextMaxSlots = Math.min(
      100,
      Math.max(managingTourney.filledSlots, Math.max(2, Number(editMaxSlots) || 48))
    );
    setSavingTourneyEdit(true);
    try {
      const updates = {
        title: cleanTitle,
        entryFee: Math.max(0, Number(editEntryFee) || 0),
        prizePool: Math.max(0, Number(editPrizePool) || 0),
        perKill: Math.max(0, Number(editPerKill) || 0),
        maxSlots: nextMaxSlots,
        startTime: editStartTime.trim().slice(0, 64) || managingTourney.startTime,
        rules: editRules.trim().slice(0, FIELD_LIMITS.RULES_MAX),
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'tournaments', managingTourney.id), updates);
      setManagingTourney({
        ...managingTourney,
        ...updates,
        updatedAt: managingTourney.updatedAt,
      });
      setFeedback({
        type: 'ok',
        text: lang === 'bn' ? 'টুর্নামেন্টের তথ্য আপডেট হয়েছে!' : 'Tournament details updated!',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tournaments/${managingTourney.id}`);
    } finally {
      setSavingTourneyEdit(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!FIELD_LIMITS.UPI_REGEX.test(cfgUpiId.trim())) {
      setFeedback({ type: 'err', text: 'Invalid UPI ID format (example: Q894990615@ybl).' });
      return;
    }
    if (!FIELD_LIMITS.ADMIN_PHONE_REGEX.test(cfgPhone.trim())) {
      setFeedback({ type: 'err', text: 'Payment phone must be 10–15 digits.' });
      return;
    }
    setSavingSettings(true);
    try {
      await setDoc(doc(db, 'app_settings', 'global'), {
        appName: cfgAppName.trim().slice(0, FIELD_LIMITS.APP_NAME_MAX) || 'Khan Tournament',
        appTagline: cfgAppTagline.trim().slice(0, 80),
        heroTitle: cfgHeroTitle.trim().slice(0, 80),
        heroSubtitle: cfgHeroSubtitle.trim().slice(0, 180),
        accentTheme: cfgAccentTheme,
        showHeroBanner: cfgShowHeroBanner,
        upiId: cfgUpiId.trim(),
        paymentPhone: cfgPhone.trim(),
        supportWhatsapp: cfgSupportWhatsapp.trim().slice(0, 20),
        announcement: cfgAnnouncement.trim().slice(0, 300),
        defaultRules: cfgDefaultRules.trim().slice(0, FIELD_LIMITS.RULES_MAX),
        minDeposit: Math.max(1, Number(cfgMinDep) || 20),
        minWithdraw: Math.max(1, Number(cfgMinWd) || 50),
        registrationEnabled: cfgRegistrationEnabled,
        maintenanceMode: cfgMaintenance,
        updatedAt: serverTimestamp(),
      });
      setFeedback({
        type: 'ok',
        text:
          lang === 'bn'
            ? 'অ্যাপ কাস্টমাইজেশন ও সেটিংস সফলভাবে সেভ হয়েছে!'
            : 'App customisation and settings saved!',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'app_settings/global');
    } finally {
      setSavingSettings(false);
    }
  };

  const pendingDepositsCount = allDeposits.filter((d) => d.status === 'pending').length;
  const pendingWithdrawalsCount = allWithdrawals.filter((w) => w.status === 'pending').length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white">{t.adminTitle}</h1>
          <p className="text-sm text-slate-400 mt-1">{t.adminSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleLoadSampleTournaments}
          className="px-4 py-2 rounded-lg bg-[#171E2B] hover:bg-white/10 border border-white/15 text-xs font-semibold text-amber-400 inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {lang === 'bn' ? '৩টি স্যাম্পল ম্যাচ যোগ করুন' : 'Create 3 Sample Matches'}
        </button>
      </div>

      {/* Admin Sub-Navigation */}
      <div className="flex items-center gap-1 p-1 bg-[#111620] border border-white/10 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'tournaments', label: lang === 'bn' ? 'টুর্নামেন্ট' : 'Tournaments', icon: Trophy },
            {
              id: 'deposits',
              label: `${lang === 'bn' ? 'ডিপোজিট' : 'Deposits'} (${pendingDepositsCount})`,
              icon: Wallet,
            },
            {
              id: 'withdrawals',
              label: `${lang === 'bn' ? 'উইথড্র' : 'Withdrawals'} (${pendingWithdrawalsCount})`,
              icon: CheckCircle2,
            },
            {
              id: 'players',
              label: `${lang === 'bn' ? 'প্লেয়ার' : 'Players'} (${allPlayers.length})`,
              icon: Users,
            },
            {
              id: 'settings',
              label: lang === 'bn' ? 'অ্যাপ কাস্টমাইজেশন' : 'App Customisation',
              icon: Settings,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSubTab(item.id);
                setFeedback(null);
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                subTab === item.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SUBTAB 1: TOURNAMENTS */}
      {subTab === 'tournaments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Create Tournament Form */}
          <form
            onSubmit={handleCreateTournament}
            className="lg:col-span-5 bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-400" />
              {lang === 'bn' ? 'নতুন টুর্নামেন্ট তৈরি করুন' : 'Create Tournament'}
            </h2>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Match Title</label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Khan Midnight Bermuda Cup"
                className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Mode</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as TournamentMode)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                >
                  <option value="Solo">Solo</option>
                  <option value="Duo">Duo</option>
                  <option value="Squad">Squad</option>
                  <option value="Clash Squad">Clash Squad</option>
                  <option value="Lone Wolf">Lone Wolf</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Map</label>
                <select
                  value={map}
                  onChange={(e) => setMap(e.target.value as TournamentMap)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                >
                  <option value="Bermuda">Bermuda</option>
                  <option value="Purgatory">Purgatory</option>
                  <option value="Kalahari">Kalahari</option>
                  <option value="Alpine">Alpine</option>
                  <option value="NeXTerra">NeXTerra</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Entry (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={entryFee}
                  onChange={(e) => setEntryFee(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Prize (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={prizePool}
                  onChange={(e) => setPrizePool(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Per Kill (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={perKill}
                  onChange={(e) => setPerKill(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Max Slots</label>
                <input
                  type="number"
                  min={2}
                  max={100}
                  value={maxSlots}
                  onChange={(e) => setMaxSlots(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Perspective</label>
                <select
                  value={perspective}
                  onChange={(e) => setPerspective(e.target.value as TournamentPerspective)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                >
                  <option value="Battle Royale">Battle Royale</option>
                  <option value="Clash Squad">Clash Squad</option>
                  <option value="Custom Room">Custom Room</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Match Date & Time</label>
              <input
                type="text"
                required
                maxLength={64}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Rules</label>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.RULES_MAX}
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={creatingTourney}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
            >
              {creatingTourney ? 'Creating...' : 'Publish Tournament'}
            </button>
          </form>

          {/* Existing Tournaments List */}
          <div className="lg:col-span-7 bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-white">
              {lang === 'bn' ? 'সব টুর্নামেন্ট পরিচালনা করুন' : 'Manage Tournaments'} (
              {tournaments.length})
            </h2>

            {tournaments.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                No tournaments created yet. Create one on the left or click "Create 3 Sample Matches".
              </p>
            ) : (
              <div className="space-y-3">
                {tournaments.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-[#0A0D12] border border-white/10 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="text-xs text-slate-400">
                        {item.mode} · {item.map} · {item.filledSlots}/{item.maxSlots} slots ·{' '}
                        <span className="text-amber-400 uppercase font-semibold">
                          {item.status}
                        </span>
                      </div>
                      <div className="font-semibold text-white text-sm">{item.title}</div>
                      <div className="text-xs font-mono text-slate-400">
                        Entry ₹{item.entryFee} · Prize ₹{item.prizePool} · Room:{' '}
                        {item.roomPublished ? 'Published' : 'Pending'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openManageTournament(item)}
                        className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap"
                      >
                        {lang === 'bn' ? 'রুম ও রেজাল্ট' : 'Room & Results'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTournament(item.id)}
                        aria-label="Delete tournament"
                        className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: DEPOSITS */}
      {subTab === 'deposits' && (
        <div className="bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-base font-bold text-white">
              {lang === 'bn'
                ? `UPI পেমেন্ট অনুমোদন (${settings.upiId} / ${settings.paymentPhone})`
                : `UPI Deposit Approvals (${settings.upiId} / ${settings.paymentPhone})`}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={depositSearch}
                onChange={(e) => setDepositSearch(e.target.value)}
                placeholder="Search UTR / IGN / Phone"
                className="px-3 py-1.5 rounded-lg bg-[#0A0D12] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() =>
                  setDepositStatusFilter((prev) => (prev === 'all' ? 'pending' : 'all'))
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                  depositStatusFilter === 'pending'
                    ? 'bg-amber-500 border-amber-500 text-slate-950'
                    : 'bg-[#0A0D12] border-white/15 text-slate-300'
                }`}
              >
                {depositStatusFilter === 'pending' ? 'Pending Only' : 'Show All'}
              </button>
            </div>
          </div>

          {allDeposits.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No deposit requests yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="pb-3 font-medium">Player</th>
                    <th className="pb-3 font-medium">Phone</th>
                    <th className="pb-3 font-medium">UTR / Ref</th>
                    <th className="pb-3 font-medium">Method</th>
                    <th className="pb-3 font-medium text-right">Amount</th>
                    <th className="pb-3 font-medium text-right">Status / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {allDeposits
                    .filter((dep) => {
                      if (depositStatusFilter === 'pending' && dep.status !== 'pending') {
                        return false;
                      }
                      const q = depositSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        dep.utrNumber.toLowerCase().includes(q) ||
                        dep.ffIgn.toLowerCase().includes(q) ||
                        dep.phone.toLowerCase().includes(q)
                      );
                    })
                    .map((dep) => (
                    <tr key={dep.id}>
                      <td className="py-3">
                        <div className="font-semibold text-white">{dep.ffIgn}</div>
                        <div className="text-slate-400">{dep.playerName}</div>
                      </td>
                      <td className="py-3 font-mono text-slate-300">{dep.phone}</td>
                      <td className="py-3 font-mono text-amber-300">{dep.utrNumber}</td>
                      <td className="py-3 text-slate-300">{dep.paymentMethod}</td>
                      <td className="py-3 font-mono font-bold text-right text-white">
                        ₹{dep.amount}
                      </td>
                      <td className="py-3 text-right">
                        {dep.status === 'pending' ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDepositDecision(dep, 'approved')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold whitespace-nowrap"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDepositDecision(dep, 'rejected')}
                              className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 font-semibold whitespace-nowrap"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`font-semibold uppercase ${
                              dep.status === 'approved' ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {dep.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: WITHDRAWALS */}
      {subTab === 'withdrawals' && (
        <div className="bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white">
            {lang === 'bn' ? 'প্লেয়ার উইথড্র রিকোয়েস্ট' : 'Player Withdrawal Requests'}
          </h2>
          {allWithdrawals.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No withdrawal requests yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="pb-3 font-medium">Player IGN</th>
                    <th className="pb-3 font-medium">Payout UPI</th>
                    <th className="pb-3 font-medium">Phone</th>
                    <th className="pb-3 font-medium text-right">Amount</th>
                    <th className="pb-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {allWithdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="py-3 font-semibold text-white">{w.ffIgn}</td>
                      <td className="py-3 font-mono text-amber-300">{w.payoutUpi}</td>
                      <td className="py-3 font-mono text-slate-300">{w.payoutPhone}</td>
                      <td className="py-3 font-mono font-bold text-right text-white">
                        ₹{w.amount}
                      </td>
                      <td className="py-3 text-right">
                        {w.status === 'pending' ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleWithdrawalDecision(w, 'paid')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold whitespace-nowrap"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => handleWithdrawalDecision(w, 'rejected')}
                              className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 font-semibold whitespace-nowrap"
                            >
                              Reject & Refund
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`font-semibold uppercase ${
                              w.status === 'paid' ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {w.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: PLAYERS */}
      {subTab === 'players' && (
        <div className="bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white">
            {lang === 'bn' ? 'রেজিস্টার্ড প্লেয়ার তালিকা' : 'Registered Players & Co-Admins'}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-white/10">
                <tr>
                  <th className="pb-3 font-medium">Player</th>
                  <th className="pb-3 font-medium">FF UID</th>
                  <th className="pb-3 font-medium">Phone</th>
                  <th className="pb-3 font-medium text-right">Wallet</th>
                  <th className="pb-3 font-medium text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {allPlayers.map((p) => (
                  <tr key={p.uid}>
                    <td className="py-3">
                      <div className="font-semibold text-white">
                        {p.ffIgn} {p.isBanned ? '(BANNED)' : ''}
                      </div>
                      <div className="text-slate-400">
                        {p.displayName} · {p.email}
                      </div>
                    </td>
                    <td className="py-3 font-mono text-slate-300">{p.ffUid}</td>
                    <td className="py-3 font-mono text-slate-300">{p.phone}</td>
                    <td className="py-3 font-mono font-bold text-right text-emerald-400">
                      ₹{p.walletBalance}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAdjustPlayerWallet(p, 50)}
                          className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-mono"
                        >
                          +₹50
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdjustPlayerWallet(p, -50)}
                          className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 font-mono"
                        >
                          -₹50
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBan(p)}
                          title={p.isBanned ? 'Unban' : 'Ban'}
                          className={`p-1.5 rounded ${
                            p.isBanned
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-red-500/15 text-red-300'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCoAdmin(p)}
                          title="Toggle Co-Admin"
                          className={`p-1.5 rounded ${
                            adminUids.has(p.uid)
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-white/5 text-slate-400 hover:text-white'
                          }`}
                        >
                          <Shield className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 5: FULL APP & THEME CUSTOMISATION STUDIO */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-7 bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-6"
          >
            <div>
              <h2 className="text-lg font-bold text-white">
                {lang === 'bn'
                  ? 'অ্যাপ ব্র্যান্ডিং, থিম ও পেমেন্ট কাস্টমাইজেশন'
                  : 'App Branding, Theme & Payment Customisation'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {lang === 'bn'
                  ? 'এখানে পরিবর্তন করলে পুরো অ্যাপে সাথে সাথে আপডেট হয়ে যাবে।'
                  : 'Changes saved here update the live app across all players immediately.'}
              </p>
            </div>

            {/* Brand & Hero Copy */}
            <div className="space-y-4 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-slate-300">
                {lang === 'bn' ? '১. ব্র্যান্ড ও হিরো সেকশন' : '1. Brand & Hero Copy'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">App Name</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.APP_NAME_MAX}
                    value={cfgAppName}
                    onChange={(e) => setCfgAppName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Brand Tagline</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={cfgAppTagline}
                    onChange={(e) => setCfgAppTagline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Arena Hero Title</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={cfgHeroTitle}
                    onChange={(e) => setCfgHeroTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Arena Hero Subtitle</label>
                  <input
                    type="text"
                    maxLength={180}
                    value={cfgHeroSubtitle}
                    onChange={(e) => setCfgHeroSubtitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Live Announcement Banner
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={cfgAnnouncement}
                  onChange={(e) => setCfgAnnouncement(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                />
              </div>
            </div>

            {/* Theme Accent Picker */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <div className="text-xs font-semibold text-slate-300">
                {lang === 'bn' ? '২. অ্যাপের অ্যাকসেন্ট থিম কালার' : '2. App Accent Theme'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(['amber', 'emerald', 'crimson', 'sky'] as const).map((themeKey) => {
                  const tok = THEME_TOKENS[themeKey];
                  const selected = cfgAccentTheme === themeKey;
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => setCfgAccentTheme(themeKey)}
                      className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                        selected
                          ? 'bg-[#0A0D12] border-white text-white'
                          : 'bg-[#0A0D12]/60 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full shrink-0 ${tok.swatch}`} />
                      <span className="text-xs font-semibold truncate">{tok.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment & Support Settings */}
            <div className="space-y-4 pt-4 border-t border-white/10">
              <div className="text-xs font-semibold text-slate-300">
                {lang === 'bn' ? '৩. পেমেন্ট UPI এবং সাপোর্ট' : '3. Payment UPI & Support'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Official UPI ID</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={cfgUpiId}
                    onChange={(e) => setCfgUpiId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Payment Mobile No.</label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={cfgPhone}
                    onChange={(e) => setCfgPhone(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Support WhatsApp</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={cfgSupportWhatsapp}
                    onChange={(e) => setCfgSupportWhatsapp(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Min Deposit (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={cfgMinDep}
                    onChange={(e) => setCfgMinDep(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Min Withdraw (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={cfgMinWd}
                    onChange={(e) => setCfgMinWd(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm font-mono text-white"
                  />
                </div>
              </div>
            </div>

            {/* Rules & Feature Toggles */}
            <div className="space-y-4 pt-4 border-t border-white/10">
              <div className="text-xs font-semibold text-slate-300">
                {lang === 'bn' ? '৪. ডিফল্ট নিয়মাবলি ও কন্ট্রোল' : '4. Default Rules & Switches'}
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Default Tournament Rules Template
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.RULES_MAX}
                  value={cfgDefaultRules}
                  onChange={(e) => setCfgDefaultRules(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0D12] border border-white/15 text-sm text-white"
                />
              </div>

              <div className="space-y-2.5">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgShowHeroBanner}
                    onChange={(e) => setCfgShowHeroBanner(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span className="text-sm text-slate-200">
                    {lang === 'bn'
                      ? 'হোম পেজে হিরো ব্যানার দেখান'
                      : 'Show Hero Spotlight Banner on Arena'}
                  </span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgRegistrationEnabled}
                    onChange={(e) => setCfgRegistrationEnabled(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span className="text-sm text-slate-200">
                    {lang === 'bn'
                      ? 'নতুন প্লেয়ার রেজিস্ট্রেশন চালু রাখুন'
                      : 'Allow New Player Registrations'}
                  </span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgMaintenance}
                    onChange={(e) => setCfgMaintenance(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span className="text-sm text-slate-200">
                    {lang === 'bn'
                      ? 'মেইনটেন্যান্স মোড (নতুন ম্যাচ জয়েন সাময়িকভাবে বন্ধ থাকবে)'
                      : 'Maintenance Mode (temporarily pauses new match joins)'}
                  </span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className={`px-6 py-3 rounded-xl font-semibold text-sm transition-colors whitespace-nowrap ${
                THEME_TOKENS[cfgAccentTheme].btn
              }`}
            >
              {savingSettings
                ? 'Saving...'
                : lang === 'bn'
                ? 'কাস্টমাইজেশন সেভ করুন'
                : 'Save All Customisations'}
            </button>
          </form>

          {/* Live Preview Card */}
          <div className="lg:col-span-5 bg-[#111620] border border-white/10 rounded-2xl p-6 space-y-4 sticky top-24">
            <div className="text-xs font-semibold text-slate-400">
              {lang === 'bn' ? 'লাইভ প্রিভিউ' : 'Live Customisation Preview'}
            </div>

            <div className="rounded-xl bg-[#0A0D12] border border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="font-bold text-white font-display">
                  {cfgAppName || 'Khan Tournament'}
                </span>
                <span
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold font-mono ${THEME_TOKENS[cfgAccentTheme].btn}`}
                >
                  ₹100 · {t.addCash}
                </span>
              </div>

              {cfgAnnouncement && (
                <div
                  className={`p-2.5 rounded-lg bg-[#111620] border ${THEME_TOKENS[cfgAccentTheme].border} text-[11px] text-slate-200`}
                >
                  {cfgAnnouncement}
                </div>
              )}

              {cfgShowHeroBanner && (
                <div className="p-4 rounded-xl bg-[#111620] border border-white/10 space-y-2">
                  <div className={`text-[11px] font-medium ${THEME_TOKENS[cfgAccentTheme].text}`}>
                    {cfgAppTagline || t.appTagline}
                  </div>
                  <div className="text-lg font-bold text-white leading-snug">
                    {cfgHeroTitle || t.heroTitle}
                  </div>
                  <div className="text-xs text-slate-400">
                    {cfgHeroSubtitle || t.heroSubtitle}
                  </div>
                  <div className="pt-2">
                    <span
                      className={`inline-block px-3.5 py-1.5 rounded-lg text-xs font-semibold ${THEME_TOKENS[cfgAccentTheme].btn}`}
                    >
                      {t.joinMatch}
                    </span>
                  </div>
                </div>
              )}

              <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-2 border-t border-white/10">
                <span>UPI: {cfgUpiId}</span>
                <span>Support: {cfgSupportWhatsapp || cfgPhone}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MANAGE TOURNAMENT MODAL (Room ID + Status + Prize Distribution) */}
      {managingTourney && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setManagingTourney(null)}
        >
          <div
            className="bg-[#111620] border border-white/15 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <div className="text-xs text-amber-400 font-semibold">
                  {managingTourney.mode} · {managingTourney.map}
                </div>
                <h3 className="text-xl font-bold text-white">{managingTourney.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setManagingTourney(null)}
                className="p-2 rounded-lg bg-[#0A0D12] text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Status Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-400">Match Status:</span>
              <div className="flex flex-wrap gap-2">
                {(['upcoming', 'live', 'completed', 'cancelled'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleUpdateTournamentStatus(managingTourney.id, st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition-colors ${
                      managingTourney.status === st
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#0A0D12] border border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Edit Match Details */}
            <form
              onSubmit={handleSaveTournamentEdits}
              className="p-4 rounded-xl bg-[#0A0D12] border border-white/10 space-y-3"
            >
              <div className="text-sm font-semibold text-white">
                {lang === 'bn' ? 'টুর্নামেন্টের তথ্য পরিবর্তন করুন' : 'Edit Tournament Details'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.TITLE_MAX}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Match Title"
                  className="px-3 py-2 rounded-lg bg-[#111620] border border-white/15 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={editStartTime}
                  onChange={(e) => setEditStartTime(e.target.value)}
                  placeholder="Start Time"
                  className="px-3 py-2 rounded-lg bg-[#111620] border border-white/15 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="text-[11px] text-slate-400">
                  Entry ₹
                  <input
                    type="number"
                    min={0}
                    value={editEntryFee}
                    onChange={(e) => setEditEntryFee(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#111620] border border-white/15 text-xs font-mono text-white"
                  />
                </label>
                <label className="text-[11px] text-slate-400">
                  Prize ₹
                  <input
                    type="number"
                    min={0}
                    value={editPrizePool}
                    onChange={(e) => setEditPrizePool(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#111620] border border-white/15 text-xs font-mono text-white"
                  />
                </label>
                <label className="text-[11px] text-slate-400">
                  Per Kill ₹
                  <input
                    type="number"
                    min={0}
                    value={editPerKill}
                    onChange={(e) => setEditPerKill(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#111620] border border-white/15 text-xs font-mono text-white"
                  />
                </label>
                <label className="text-[11px] text-slate-400">
                  Max Slots
                  <input
                    type="number"
                    min={Math.max(2, managingTourney.filledSlots)}
                    max={100}
                    value={editMaxSlots}
                    onChange={(e) => setEditMaxSlots(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#111620] border border-white/15 text-xs font-mono text-white"
                  />
                </label>
              </div>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.RULES_MAX}
                value={editRules}
                onChange={(e) => setEditRules(e.target.value)}
                placeholder="Match rules"
                className="w-full px-3 py-2 rounded-lg bg-[#111620] border border-white/15 text-xs text-white"
              />
              <button
                type="submit"
                disabled={savingTourneyEdit}
                className="px-4 py-2 rounded-lg bg-[#171E2B] hover:bg-white/10 border border-white/15 text-white font-semibold text-xs whitespace-nowrap"
              >
                {savingTourneyEdit ? 'Updating...' : 'Update Match Details'}
              </button>
            </form>

            {/* Room Credentials Publisher */}
            <form
              onSubmit={handleSaveRoomCredentials}
              className="p-4 rounded-xl bg-[#0A0D12] border border-white/10 space-y-3"
            >
              <div className="text-sm font-semibold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400" />
                Publish Custom Room ID & Password
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Room ID (e.g. 4829103)"
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#111620] border border-white/15 text-sm font-mono text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Password (e.g. KHAN99)"
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#111620] border border-white/15 text-sm font-mono text-white"
                />
              </div>
              <input
                type="text"
                placeholder="Optional note (e.g. Room opens 8:20 PM, no AWM)"
                value={roomNote}
                onChange={(e) => setRoomNote(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#111620] border border-white/15 text-xs text-white"
              />
              <button
                type="submit"
                disabled={savingRoom}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap"
              >
                {savingRoom ? 'Publishing...' : 'Publish Room to Joined Players'}
              </button>
            </form>

            {/* Participants & Prize Distribution */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-white">
                Joined Players & Prize Payout ({tourneyParticipants.length})
              </h4>
              {tourneyParticipants.length === 0 ? (
                <p className="text-xs text-slate-400">No players joined yet.</p>
              ) : (
                <div className="space-y-2">
                  {tourneyParticipants.map((p) => (
                    <ParticipantPayoutRow
                      key={p.uid}
                      participant={p}
                      perKill={managingTourney.perKill}
                      onAward={handleAwardParticipant}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ParticipantPayoutRow: React.FC<{
  participant: TournamentParticipant;
  perKill: number;
  onAward: (
    p: TournamentParticipant,
    kills: number,
    rank: number,
    prize: number,
    markWinner: boolean
  ) => Promise<void>;
}> = ({ participant, perKill, onAward }) => {
  const [kills, setKills] = useState(String(participant.kills));
  const [rank, setRank] = useState(String(participant.rank || 1));
  const [prize, setPrize] = useState(String(participant.kills * perKill));
  const [winner, setWinner] = useState(participant.status === 'winner');
  const [saving, setSaving] = useState(false);

  return (
    <div className="p-3 rounded-xl bg-[#0A0D12] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div>
        <div className="font-semibold text-white">
          #{participant.slotNumber} {participant.ffIgn}
        </div>
        <div className="font-mono text-slate-400">
          UID {participant.ffUid} · Won: ₹{participant.prizeWon}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-slate-400">
          Kills
          <input
            type="number"
            min={0}
            value={kills}
            onChange={(e) => setKills(e.target.value)}
            className="w-14 px-2 py-1 rounded bg-[#111620] border border-white/15 font-mono text-white"
          />
        </label>
        <label className="flex items-center gap-1 text-slate-400">
          Rank
          <input
            type="number"
            min={1}
            value={rank}
            onChange={(e) => setRank(e.target.value)}
            className="w-14 px-2 py-1 rounded bg-[#111620] border border-white/15 font-mono text-white"
          />
        </label>
        <label className="flex items-center gap-1 text-slate-400">
          Credit ₹
          <input
            type="number"
            min={0}
            value={prize}
            onChange={(e) => setPrize(e.target.value)}
            className="w-16 px-2 py-1 rounded bg-[#111620] border border-white/15 font-mono text-emerald-400"
          />
        </label>
        <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={winner}
            onChange={(e) => setWinner(e.target.checked)}
            className="accent-amber-500"
          />
          Winner
        </label>
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await onAward(
                participant,
                Math.max(0, Number(kills) || 0),
                Math.max(0, Number(rank) || 0),
                Math.max(0, Number(prize) || 0),
                winner
              );
            } finally {
              setSaving(false);
            }
          }}
          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold inline-flex items-center gap-1 whitespace-nowrap"
        >
          <Check className="w-3.5 h-3.5" />
          {saving ? '...' : 'Save & Pay'}
        </button>
      </div>
    </div>
  );
};
