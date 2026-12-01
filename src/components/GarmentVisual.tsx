import React, { useEffect, useState } from 'react';
import { Shirt } from 'lucide-react';

interface GarmentVisualProps {
  imageUrl?: string;
  svgSilhouette?: string;
  name: string;
  colors?: string[];
  className?: string;
}

const COLOR_HEX_MAP: Record<string, string> = {
  black: '#1A1A1A',
  charcoal: '#36393D',
  grey: '#8C9096',
  slate: '#58616E',
  white: '#F7F6F2',
  'off-white': '#F2EFE9',
  ivory: '#F5F0E1',
  cream: '#F3EAD8',
  beige: '#D9CBB8',
  oatmeal: '#D6C8B4',
  sand: '#C9B99F',
  khaki: '#B8A682',
  taupe: '#9D8E80',
  champagne: '#E5D3B3',
  brown: '#6B4C35',
  espresso: '#3E2723',
  'dark brown': '#422B1D',
  tan: '#C18B5B',
  navy: '#1F2D46',
  indigo: '#2E4369',
  blue: '#3D5F8A',
  sage: '#8FA08B',
  emerald: '#1E5B45',
  'forest green': '#244A39',
  green: '#3B6E52',
  olive: '#68734A',
  burgundy: '#6E2634',
  maroon: '#5E1F2A',
  gold: '#C49A45',
  silver: '#B8BDC4',
};

function resolveColorHex(colors?: string[]): string {
  if (!colors || colors.length === 0) return '#D6C8B4';
  const key = colors[0].toLowerCase().trim();
  return COLOR_HEX_MAP[key] || '#B8ADA0';
}

export const GarmentVisual: React.FC<GarmentVisualProps> = ({
  imageUrl,
  svgSilhouette,
  name,
  colors,
  className = 'w-full h-56',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#F3F1ED] ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const fillHex = resolveColorHex(colors);
  const isVeryLight = ['#F7F6F2', '#F2EFE9', '#F5F0E1', '#F3EAD8'].includes(fillHex);
  const strokeHex = isVeryLight ? '#5C5852' : '#141413';

  return (
    <div
      className={`relative overflow-hidden bg-[#F3F1ED] flex flex-col items-center justify-center p-4 ${className}`}
      aria-label={name}
    >
      {svgSilhouette === 'trousers' && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <path
            d="M34 18 H86 L92 104 H66 L60 54 L54 104 H28 Z"
            fill={fillHex}
            stroke={strokeHex}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="35" y1="26" x2="85" y2="26" stroke={strokeHex} strokeWidth="1.6" />
        </svg>
      )}
      {(svgSilhouette === 'shirt' || svgSilhouette === 'polo' || svgSilhouette === 'tee') && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <path
            d="M40 20 L20 34 L28 54 L38 48 V100 H82 V48 L92 54 L100 34 L80 20 L68 28 C63 31 57 31 52 28 Z"
            fill={fillHex}
            stroke={strokeHex}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {svgSilhouette !== 'tee' && (
            <line x1="60" y1="30" x2="60" y2="96" stroke={strokeHex} strokeWidth="1.5" strokeDasharray="3 3" />
          )}
        </svg>
      )}
      {(svgSilhouette === 'jacket' || svgSilhouette === 'coat') && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <path
            d={
              svgSilhouette === 'coat'
                ? 'M38 14 L18 32 L26 60 L36 54 V108 H84 V54 L94 60 L102 32 L82 14 L68 22 L60 40 L52 22 Z'
                : 'M38 18 L16 36 L24 62 L36 56 V102 H84 V56 L96 62 L104 36 L82 18 L68 24 L60 40 L52 24 Z'
            }
            fill={fillHex}
            stroke={strokeHex}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="60" y1="40" x2="60" y2={svgSilhouette === 'coat' ? '108' : '102'} stroke={strokeHex} strokeWidth="1.8" />
        </svg>
      )}
      {svgSilhouette === 'dress' && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <path
            d="M44 18 L52 34 H68 L76 18 L82 32 L72 48 L92 104 H28 L48 48 L38 32 Z"
            fill={fillHex}
            stroke={strokeHex}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="46" y1="48" x2="74" y2="48" stroke={strokeHex} strokeWidth="2" />
        </svg>
      )}
      {(svgSilhouette === 'sneaker' || svgSilhouette === 'loafer') && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <path
            d="M22 72 C24 54 34 46 44 46 L56 60 C68 64 84 64 98 72 C102 74 102 84 96 86 H24 C20 86 20 78 22 72 Z"
            fill={fillHex}
            stroke={strokeHex}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="22" y1="81" x2="99" y2="81" stroke={strokeHex} strokeWidth="1.8" />
        </svg>
      )}
      {svgSilhouette === 'heels' && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <path
            d="M26 42 L34 42 L44 68 C56 76 74 78 96 80 C99 81 98 88 92 88 H62 L40 68 L34 88 H26 V42 Z"
            fill={fillHex}
            stroke={strokeHex}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {svgSilhouette === 'bag' && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <path
            d="M44 40 V30 C44 20 76 20 76 30 V40"
            fill="none"
            stroke={strokeHex}
            strokeWidth="2.2"
          />
          <rect
            x="28"
            y="40"
            width="64"
            height="58"
            rx="6"
            fill={fillHex}
            stroke={strokeHex}
            strokeWidth="2.2"
          />
        </svg>
      )}
      {svgSilhouette === 'belt' && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <rect x="18" y="52" width="84" height="16" rx="4" fill={fillHex} stroke={strokeHex} strokeWidth="2.2" />
          <rect x="46" y="48" width="18" height="24" rx="2" fill="none" stroke={strokeHex} strokeWidth="2.4" />
        </svg>
      )}
      {svgSilhouette === 'jewelry' && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <circle cx="42" cy="40" r="8" fill={fillHex} stroke={strokeHex} strokeWidth="2" />
          <path d="M42 48 L34 74 L42 86 L50 74 Z" fill={fillHex} stroke={strokeHex} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="78" cy="40" r="8" fill={fillHex} stroke={strokeHex} strokeWidth="2" />
          <path d="M78 48 L70 74 L78 86 L86 74 Z" fill={fillHex} stroke={strokeHex} strokeWidth="2" strokeLinejoin="round" />
        </svg>
      )}
      {(svgSilhouette === 'watch' || svgSilhouette === 'scarf') && (
        <svg viewBox="0 0 120 120" className="w-24 h-24" aria-hidden="true">
          <circle cx="60" cy="60" r="24" fill={fillHex} stroke={strokeHex} strokeWidth="2.2" />
          <line x1="60" y1="60" x2="60" y2="46" stroke={strokeHex} strokeWidth="2" strokeLinecap="round" />
          <line x1="60" y1="60" x2="70" y2="66" stroke={strokeHex} strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
      {!svgSilhouette && <Shirt className="w-10 h-10 text-[#6E5A44]" strokeWidth={1.5} />}
      <div className="mt-2 flex items-center gap-1.5">
        {(colors || []).slice(0, 3).map((c) => (
          <span
            key={c}
            title={c}
            className="w-3 h-3 rounded-full border border-[#141413]/20"
            style={{ backgroundColor: resolveColorHex([c]) }}
          />
        ))}
      </div>
    </div>
  );
};
