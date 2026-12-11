import React, { useState } from 'react';
import { Crosshair } from 'lucide-react';
import { TournamentMap } from '../types';

export const HERO_BANNER_SRC = '/src/assets/images/hero_arena_banner_1796998633549.jpg';
export const TROPHY_SRC = '/src/assets/images/trophy_championship_1796998633857.jpg';

const MAP_IMAGE_PATHS: Partial<Record<TournamentMap, string>> = {
  Bermuda: '/src/assets/images/map_bermuda_1796998634139.jpg',
  Purgatory: '/src/assets/images/map_purgatory_1796998633058.jpg',
  Kalahari: '/src/assets/images/map_kalahari_1796998634798.jpg',
};

const MAP_GRADIENTS: Record<TournamentMap, string> = {
  Bermuda: 'from-emerald-950 via-slate-900 to-amber-950',
  Purgatory: 'from-sky-950 via-slate-900 to-amber-950',
  Kalahari: 'from-amber-950 via-stone-900 to-orange-950',
  Alpine: 'from-slate-800 via-slate-900 to-sky-950',
  NeXTerra: 'from-indigo-950 via-slate-900 to-amber-950',
};

interface MapArtworkProps {
  map: TournamentMap;
  title: string;
  className?: string;
}

export const MapArtwork: React.FC<MapArtworkProps> = ({ map, title, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = MAP_IMAGE_PATHS[map];

  if (!src || imgFailed) {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br ${MAP_GRADIENTS[map]} flex items-center justify-center ${className}`}
      >
        <svg
          className="absolute inset-0 w-full h-full opacity-20"
          viewBox="0 0 400 300"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M0 240 L80 175 L155 210 L235 120 L315 170 L400 95 L400 300 L0 300 Z"
            fill="currentColor"
            className="text-amber-400/30"
          />
          <circle cx="200" cy="140" r="78" stroke="currentColor" strokeWidth="1" strokeDasharray="6 6" className="text-amber-300/40" />
          <line x1="200" y1="40" x2="200" y2="240" stroke="currentColor" strokeWidth="1" className="text-amber-300/20" />
          <line x1="100" y1="140" x2="300" y2="140" stroke="currentColor" strokeWidth="1" className="text-amber-300/20" />
        </svg>
        <div className="relative z-10 flex flex-col items-center gap-1.5 text-center px-4">
          <Crosshair className="w-7 h-7 text-amber-400" />
          <span className="text-sm font-semibold tracking-wide text-slate-100">{map}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
      <img
        src={src}
        alt={`${map} map — ${title}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#111620] via-[#111620]/30 to-transparent" />
    </div>
  );
};
