import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Check, Copy, KeyRound, Trophy } from 'lucide-react';
import { db } from '../firebase';
import { COPY, Lang } from '../i18n';
import { RoomCredentials, Tournament, TournamentParticipant, UserProfile } from '../types';
import { MapArtwork } from './MapArtwork';

interface MyMatchesViewProps {
  lang: Lang;
  profile: UserProfile;
  tournaments: Tournament[];
  joinedTournamentIds: Set<string>;
  onGoTournaments: () => void;
}

interface JoinedMatchBundle {
  tournament: Tournament;
  participant: TournamentParticipant | null;
  room: RoomCredentials | null;
}

export const MyMatchesView: React.FC<MyMatchesViewProps> = ({
  lang,
  profile,
  tournaments,
  joinedTournamentIds,
  onGoTournaments,
}) => {
  const t = COPY[lang];
  const [items, setItems] = useState<JoinedMatchBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const joinedList = tournaments.filter((item) => joinedTournamentIds.has(item.id));

  useEffect(() => {
    let cancelled = false;
    const loadJoinedDetails = async () => {
      if (joinedList.length === 0) {
        setItems([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const bundles = await Promise.all(
          joinedList.map(async (tourney) => {
            let participant: TournamentParticipant | null = null;
            let room: RoomCredentials | null = null;
            try {
              const pSnap = await getDoc(
                doc(db, 'tournaments', tourney.id, 'participants', profile.uid)
              );
              if (pSnap.exists()) {
                participant = pSnap.data() as TournamentParticipant;
              }
            } catch {
              // ignore individual missing doc
            }
            if (participant && tourney.roomPublished) {
              try {
                const rSnap = await getDoc(
                  doc(db, 'tournaments', tourney.id, 'room_info', 'credentials')
                );
                if (rSnap.exists()) {
                  room = rSnap.data() as RoomCredentials;
                }
              } catch {
                // ignore if unpublished
              }
            }
            return { tournament: tourney, participant, room };
          })
        );
        if (!cancelled) {
          setItems(bundles.filter((b) => b.participant !== null));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadJoinedDetails();
    return () => {
      cancelled = true;
    };
  }, [profile.uid, tournaments, joinedTournamentIds]);

  const copyText = async (value: string, key: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1500);
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-400">
        {lang === 'bn' ? 'আপনার ম্যাচগুলো লোড হচ্ছে...' : 'Loading your registered matches...'}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-[#111620] border border-white/10 rounded-2xl p-12 text-center space-y-4">
        <Trophy className="w-9 h-9 text-amber-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">
          {lang === 'bn' ? 'আপনি এখনো কোনো ম্যাচে জয়েন করেননি' : 'You have not joined any matches yet'}
        </h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          {lang === 'bn'
            ? 'টুর্নামেন্ট পেজ থেকে আপনার পছন্দের সোলো, ডুয়ো বা স্কোয়াড ম্যাচে জয়েন করুন।'
            : 'Pick an upcoming Solo, Duo, or Squad match from the Tournaments tab to claim your slot.'}
        </p>
        <button
          type="button"
          onClick={onGoTournaments}
          className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm whitespace-nowrap"
        >
          {t.navTournaments}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">{t.navMyMatches}</h1>
        <p className="text-sm text-slate-400 mt-1">
          {lang === 'bn'
            ? 'আপনার জয়েন করা ম্যাচের স্লট নম্বর, রুম আইডি ও প্রাইজ ফলাফল।'
            : 'Your slot numbers, live custom room credentials, and match payouts.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {items.map(({ tournament, participant, room }) => (
          <div
            key={tournament.id}
            className="bg-[#111620] border border-white/10 rounded-xl overflow-hidden flex flex-col"
          >
            <div className="h-36 relative">
              <MapArtwork map={tournament.map} title={tournament.title} className="w-full h-full" />
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400">
                    {tournament.mode} · {tournament.map} · {tournament.startTime}
                  </div>
                  <h3 className="text-lg font-bold text-white mt-1">{tournament.title}</h3>
                </div>
                <span className="text-xs font-mono font-semibold text-amber-400 shrink-0">
                  Slot #{participant?.slotNumber}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 py-3 border-y border-white/10 text-xs">
                <div>
                  <div className="text-slate-400">Status</div>
                  <div className="font-semibold text-white mt-0.5 uppercase">
                    {tournament.status}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Kills</div>
                  <div className="font-mono font-bold text-white mt-0.5">
                    {participant?.kills ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Prize Won</div>
                  <div className="font-mono font-bold text-emerald-400 mt-0.5">
                    ₹{participant?.prizeWon ?? 0}
                  </div>
                </div>
              </div>

              {room ? (
                <div className="p-3.5 rounded-xl bg-[#0A0D12] border border-amber-500/30 space-y-2.5">
                  <div className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    {lang === 'bn' ? 'রুম আইডি ও পাসওয়ার্ড' : 'Room Credentials'}
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="flex items-center justify-between bg-[#111620] px-3 py-2 rounded-lg">
                      <div>
                        <span className="text-slate-400 block text-[10px]">ID</span>
                        <span className="font-mono font-bold text-white">{room.roomId}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(room.roomId, `${tournament.id}_id`)}
                        className="text-amber-400 p-1"
                      >
                        {copiedId === `${tournament.id}_id` ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center justify-between bg-[#111620] px-3 py-2 rounded-lg">
                      <div>
                        <span className="text-slate-400 block text-[10px]">PASS</span>
                        <span className="font-mono font-bold text-amber-400">
                          {room.roomPassword}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(room.roomPassword, `${tournament.id}_pass`)}
                        className="text-amber-400 p-1"
                      >
                        {copiedId === `${tournament.id}_pass` ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400">
                  {lang === 'bn'
                    ? 'রুম আইডি ও পাসওয়ার্ড ম্যাচ শুরুর আগে এখানে প্রকাশিত হবে।'
                    : 'Room ID and password will appear here shortly before match start.'}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
