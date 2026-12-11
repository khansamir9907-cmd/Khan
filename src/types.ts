import { Timestamp } from 'firebase/firestore';

export type TournamentMode = 'Solo' | 'Duo' | 'Squad' | 'Clash Squad' | 'Lone Wolf';
export type TournamentMap = 'Bermuda' | 'Purgatory' | 'Kalahari' | 'Alpine' | 'NeXTerra';
export type TournamentPerspective = 'Battle Royale' | 'Clash Squad' | 'Custom Room';
export type TournamentStatus = 'upcoming' | 'live' | 'completed' | 'cancelled';

export type AccentTheme = 'amber' | 'emerald' | 'crimson' | 'sky';

export const THEME_TOKENS: Record<
  AccentTheme,
  {
    label: string;
    swatch: string;
    btn: string;
    text: string;
    navActive: string;
    border: string;
    progress: string;
    ring: string;
  }
> = {
  amber: {
    label: 'Amber Gold',
    swatch: 'bg-amber-500',
    btn: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
    text: 'text-amber-400',
    navActive: 'text-amber-400 border-b border-amber-400',
    border: 'border-amber-500/30',
    progress: 'bg-amber-500',
    ring: 'focus:border-amber-500',
  },
  emerald: {
    label: 'Tactical Emerald',
    swatch: 'bg-emerald-500',
    btn: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
    text: 'text-emerald-400',
    navActive: 'text-emerald-400 border-b border-emerald-400',
    border: 'border-emerald-500/30',
    progress: 'bg-emerald-500',
    ring: 'focus:border-emerald-500',
  },
  crimson: {
    label: 'Crimson Strike',
    swatch: 'bg-rose-500',
    btn: 'bg-rose-500 hover:bg-rose-400 text-white',
    text: 'text-rose-400',
    navActive: 'text-rose-400 border-b border-rose-400',
    border: 'border-rose-500/30',
    progress: 'bg-rose-500',
    ring: 'focus:border-rose-500',
  },
  sky: {
    label: 'Sky Cobalt',
    swatch: 'bg-sky-500',
    btn: 'bg-sky-500 hover:bg-sky-400 text-slate-950',
    text: 'text-sky-400',
    navActive: 'text-sky-400 border-b border-sky-400',
    border: 'border-sky-500/30',
    progress: 'bg-sky-500',
    ring: 'focus:border-sky-500',
  },
};

export interface AppSettings {
  appName: string;
  upiId: string;
  paymentPhone: string;
  announcement: string;
  minDeposit: number;
  minWithdraw: number;
  maintenanceMode: boolean;
  appTagline?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  accentTheme?: AccentTheme;
  defaultRules?: string;
  supportWhatsapp?: string;
  registrationEnabled?: boolean;
  showHeroBanner?: boolean;
  updatedAt?: Timestamp;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appName: 'Khan Tournament',
  upiId: 'Q894990615@ybl',
  paymentPhone: '9907386094',
  announcement:
    'স্বাগতম Khan Tournament-এ! প্রতিদিন সোলো, ডুয়ো ও স্কোয়াড ফ্রী ফায়ার কাস্টম ম্যাচ খেলুন এবং জিতে নিন ইনস্ট্যান্ট প্রাইজ।',
  minDeposit: 20,
  minWithdraw: 50,
  maintenanceMode: false,
  appTagline: 'ফ্রী ফায়ার কাস্টম টুর্নামেন্ট প্ল্যাটফর্ম',
  heroTitle: 'প্রো কাস্টম রুম এরিনা',
  heroSubtitle: 'প্রতিদিন লাইভ সোলো, ডুয়ো, স্কোয়াড ও ক্ল্যাশ স্কোয়াড ম্যাচ',
  accentTheme: 'amber',
  defaultRules: 'No emulator, no hacks, no teaming. Join room 10 mins before start time.',
  supportWhatsapp: '9907386094',
  registrationEnabled: true,
  showHeroBanner: true,
};

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  ffIgn: string;
  ffUid: string;
  pinHash: string;
  walletBalance: number;
  totalWins: number;
  totalKills: number;
  matchesPlayed: number;
  isBanned: boolean;
  role: 'player' | 'admin';
  lastJoinedTournamentId?: string;
  lastWithdrawalId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Tournament {
  id: string;
  title: string;
  mode: TournamentMode;
  map: TournamentMap;
  perspective: TournamentPerspective;
  entryFee: number;
  prizePool: number;
  perKill: number;
  maxSlots: number;
  filledSlots: number;
  startTime: string;
  status: TournamentStatus;
  rules: string;
  roomPublished: boolean;
  winnerIgn: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomCredentials {
  roomId: string;
  roomPassword: string;
  roomNote: string;
  updatedAt?: Timestamp;
}

export interface TournamentParticipant {
  uid: string;
  tournamentId: string;
  ffIgn: string;
  ffUid: string;
  slotNumber: number;
  entryFeePaid: number;
  kills: number;
  rank: number;
  prizeWon: number;
  status: 'joined' | 'played' | 'winner' | 'disqualified';
  joinedAt?: Timestamp;
}

export interface DepositRequest {
  id: string;
  uid: string;
  playerName: string;
  ffIgn: string;
  phone: string;
  amount: number;
  utrNumber: string;
  paymentMethod: 'UPI' | 'PhonePe' | 'GPay' | 'Paytm';
  upiIdUsed: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WithdrawalRequest {
  id: string;
  uid: string;
  ffIgn: string;
  payoutUpi: string;
  payoutPhone: string;
  amount: number;
  status: 'pending' | 'paid' | 'rejected';
  adminNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WalletTransaction {
  id: string;
  uid: string;
  type: 'deposit' | 'entry_fee' | 'prize_win' | 'withdrawal' | 'refund' | 'admin_adjustment';
  amount: number;
  description: string;
  referenceId: string;
  createdAt?: Timestamp;
}

export const FIELD_LIMITS = {
  APP_NAME_MAX: 60,
  UPI_REGEX: /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9]{2,20}$/,
  PHONE_REGEX: /^[0-9+\- ]{10,15}$/,
  ADMIN_PHONE_REGEX: /^[0-9]{10,15}$/,
  FF_UID_REGEX: /^[0-9]{6,15}$/,
  PIN_REGEX: /^[0-9]{4,6}$/,
  PASSWORD_MIN: 4,
  PASSWORD_MAX: 32,
  OTP_REGEX: /^[0-9]{6}$/,
  DISPLAY_NAME_MAX: 60,
  FF_IGN_MAX: 30,
  TITLE_MAX: 80,
  RULES_MAX: 1000,
  UTR_MAX: 40,
  NOTE_MAX: 200,
};
