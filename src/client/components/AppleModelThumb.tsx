import React, { useId } from 'react';
import { getAppleVisualSpec } from './appleModelSpecs';

export * from './appleModelSpecs';

// Closed mathematical Apple silhouette centered around (12, 13) in 24x24 space
const APPLE_LOGO_BODY =
  'M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83Z';
const APPLE_LOGO_LEAF =
  'M15.96 6.3c.67-.81 1.12-1.94 1-3.05-.96.04-2.13.64-2.82 1.45-.61.7-1.15 1.85-.99 2.94 1.07.08 2.15-.53 2.81-1.34Z';

function CameraLens({
  cx,
  cy,
  r = 5,
  ring,
  apertureAccent,
}: {
  cx: number;
  cy: number;
  r?: number;
  ring: string;
  apertureAccent?: string;
}) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#141821" stroke={ring} strokeWidth="1.2" />
      <circle cx={cx} cy={cy} r={r * 0.64} fill="#0B1324" stroke={apertureAccent || 'none'} strokeWidth="0.6" />
      <circle cx={cx} cy={cy} r={r * 0.34} fill="#1D3557" opacity="0.85" />
      <circle cx={cx - r * 0.24} cy={cy - r * 0.24} r={r * 0.16} fill="#FFFFFF" opacity="0.65" />
    </g>
  );
}

export interface AppleModelThumbProps {
  model: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const AppleModelThumb: React.FC<AppleModelThumbProps> = ({
  model,
  color = '',
  size = 'md',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const spec = getAppleVisualSpec(model, color);

  const sizeClasses =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
        ? 'w-14 h-14 rounded-2xl'
        : 'w-11 h-11 rounded-xl';

  // Book-style wide foldable chassis for iPhone Duo vs tablet vs phone
  const isDuo = spec.layout === 'duo-fold';
  const bodyX = isDuo ? 12 : spec.layout === 'ipad' ? 16 : spec.isLargeBody ? 19.5 : 21;
  const bodyW = isDuo ? 76 : spec.layout === 'ipad' ? 68 : spec.isLargeBody ? 61 : 58;
  const bodyRx = isDuo ? 10 : spec.layout === 'ipad' ? 9 : 12.5;
  const logoX = isDuo ? 69 : 50;
  const logoScale = isDuo ? 0.5 : 0.58;

  return (
    <div
      data-model-layout={spec.layout}
      title={model}
      className={`apple-model-thumb shrink-0 relative overflow-hidden flex items-end justify-center select-none ${sizeClasses} ${className}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={spec.bodyTop} />
            <stop offset="100%" stopColor={spec.bodyBottom} />
          </linearGradient>
          <linearGradient id={`screen-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="55%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>

        {/* Subtle chassis ambient shadow */}
        <rect x={bodyX + 1.5} y="10.5" width={bodyW} height="98" rx={bodyRx} fill="#0F172A" opacity="0.15" />

        {/* Side hardware buttons */}
        {!isDuo && (
          <>
            <rect x={bodyX - 1.3} y="29" width="1.6" height="8" rx="0.8" fill={spec.frameStroke} />
            <rect x={bodyX - 1.3} y="40" width="1.6" height="8" rx="0.8" fill={spec.frameStroke} />
          </>
        )}
        <rect x={bodyX + bodyW - 0.3} y="34" width="1.6" height="12" rx="0.8" fill={spec.frameStroke} />

        {/* Back glass & metallic frame */}
        <rect
          x={bodyX}
          y="9"
          width={bodyW}
          height="98"
          rx={bodyRx}
          fill={`url(#bg-${uid})`}
          stroke={spec.frameStroke}
          strokeWidth="1.5"
        />

        {/* iPhone Duo Book-Foldable Left Outer Display + Center Grade-5 Titanium Hinge */}
        {isDuo && (
          <g>
            {/* Left cover display panel */}
            <rect
              x={bodyX + 2.5}
              y="12"
              width="33"
              height="92"
              rx="7.5"
              fill={`url(#screen-${uid})`}
              stroke={spec.islandStroke}
              strokeWidth="0.7"
            />
            {/* Dynamic Island pill on outer display */}
            <rect x={bodyX + 14.5} y="15.5" width="9" height="2.4" rx="1.2" fill="#020617" />
            {/* Subtle wallpaper glow on outer screen */}
            <circle cx={bodyX + 19} cy="48" r="11" fill={spec.islandStroke} opacity="0.18" />
            {/* Center mirror-polished Grade-5 titanium hinge seam */}
            <line x1="50" y1="9.5" x2="50" y2="106" stroke={spec.frameStroke} strokeWidth="1.6" />
            <line x1="49" y1="10" x2="49" y2="106" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="0.6" />
          </g>
        )}

        {/* Subtle top edge specular highlight */}
        <path
          d={`M ${bodyX + 8} 10.2 H ${bodyX + bodyW - 8}`}
          stroke="#FFFFFF"
          strokeOpacity="0.32"
          strokeWidth="1"
          strokeLinecap="round"
        />

        {/* Apple Logo */}
        {spec.isApple && (
          <g
            transform={`translate(${logoX}, 59) scale(${logoScale}) translate(-12, -13)`}
            fill={spec.logoColor}
            opacity={spec.logoOpacity}
          >
            <path d={APPLE_LOGO_BODY} />
            <path d={APPLE_LOGO_LEAF} />
          </g>
        )}

        {/* iPhone Duo Horizontal Dual-Fusion Plateau Bar on Right Back Wing */}
        {isDuo && (
          <g>
            <rect
              x="53.5"
              y="14"
              width="31"
              height="15.5"
              rx="6"
              fill={spec.islandFill}
              stroke={spec.islandStroke}
              strokeWidth="1"
            />
            <CameraLens cx={60} cy={21.8} r={4.3} ring={spec.islandStroke} />
            <CameraLens cx={70} cy={21.8} r={4.3} ring={spec.islandStroke} />
            <circle cx={79.5} cy={18.5} r="1.7" fill="#FEF3C7" />
            <circle cx={79.5} cy={25} r="1.7" fill="#232733" />
          </g>
        )}

        {/* iPhone 18 Pro / Pro Max Variable-Aperture Full-Width Camera Plateau */}
        {spec.layout === 'pro-18-bar' && (
          <g>
            <rect x={bodyX + 4} y="14" width={bodyW - 8} height="27.5" rx="7" fill={spec.islandFill} stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 11.5} cy={20.8} r={4.9} ring={spec.islandStroke} apertureAccent="#F59E0B" />
            <CameraLens cx={bodyX + 11.5} cy={34} r={4.9} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 23.8} cy={27.4} r={4.9} ring={spec.islandStroke} />
            <circle cx={bodyX + bodyW - 10} cy={19.5} r="2.2" fill="#FEF3C7" />
            <circle cx={bodyX + bodyW - 10} cy={35.2} r="2.2" fill="#232733" />
          </g>
        )}

        {/* iPhone 17 Pro / Pro Max Full-Width Camera Bar */}
        {spec.layout === 'pro-17-bar' && (
          <g>
            <rect x={bodyX + 4} y="14" width={bodyW - 8} height="27" rx="7" fill={spec.islandFill} stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 11.5} cy={20.8} r={4.8} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 11.5} cy={33.8} r={4.8} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 23.5} cy={27.3} r={4.8} ring={spec.islandStroke} />
            <circle cx={bodyX + bodyW - 10} cy={19.5} r="2.1" fill="#FEF3C7" />
            <circle cx={bodyX + bodyW - 10} cy={35} r="2.1" fill="#232733" />
          </g>
        )}

        {/* iPhone Air Horizontal Single-Camera Plateau Bar */}
        {spec.layout === 'air-bar' && (
          <g>
            <rect x={bodyX + 4} y="14.5" width={bodyW - 8} height="15" rx="7.5" fill={spec.islandFill} stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 12} cy={22} r={4.8} ring={spec.islandStroke} />
            <circle cx={bodyX + bodyW - 10.5} cy={22} r="2" fill="#FEF3C7" stroke={spec.islandStroke} strokeWidth="0.6" />
            <circle cx={bodyX + bodyW - 16} cy={22} r="0.8" fill="#232733" opacity="0.7" />
          </g>
        )}

        {/* iPhone 11 Pro -> 16 Pro Square Triple Camera Island */}
        {spec.layout === 'pro-triple' && (
          <g>
            <rect x={bodyX + 4.5} y="14" width="27" height="27.5" rx="7" fill={spec.islandFill} stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 11.5} cy={21} r={4.9} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 11.5} cy={34.2} r={4.9} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 24} cy={27.6} r={4.9} ring={spec.islandStroke} />
            <circle cx={bodyX + 24} cy={19} r="2.1" fill="#FEF3C7" stroke={spec.islandStroke} strokeWidth="0.6" />
            <circle cx={bodyX + 24} cy={36} r="2.1" fill="#232733" />
          </g>
        )}

        {spec.layout === 'dual-diagonal' && (
          <g>
            <rect x={bodyX + 4.5} y="14" width="25.5" height="25.5" rx="6.8" fill={spec.islandFill} stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 11.3} cy={20.8} r={4.9} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 22.8} cy={32.4} r={4.9} ring={spec.islandStroke} />
            <circle cx={bodyX + 23} cy={19.5} r="2" fill="#FEF3C7" stroke={spec.islandStroke} strokeWidth="0.6" />
            <circle cx={bodyX + 11.2} cy={33.2} r="0.9" fill="#232733" opacity="0.7" />
          </g>
        )}

        {spec.layout === 'dual-vertical' && (
          <g>
            <rect x={bodyX + 4.5} y="14" width="24.5" height="26.5" rx="6.8" fill={spec.islandFill} stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 11.5} cy={20.8} r={4.8} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 11.5} cy={33.5} r={4.8} ring={spec.islandStroke} />
            <circle cx={bodyX + 23.2} cy={27.2} r="2.1" fill="#FEF3C7" stroke={spec.islandStroke} strokeWidth="0.6" />
          </g>
        )}

        {spec.layout === 'dual-pill-16' && (
          <g>
            <rect x={bodyX + 5} y="14" width="15.5" height="26.5" rx="7.75" fill={spec.islandFill} stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 12.75} cy={20.8} r={4.7} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 12.75} cy={33.5} r={4.7} ring={spec.islandStroke} />
            <circle cx={bodyX + 25} cy={27.2} r="2" fill="#FEF3C7" stroke={spec.islandStroke} strokeWidth="0.6" />
          </g>
        )}

        {spec.layout === 'xs-pill' && (
          <g>
            <rect x={bodyX + 6} y="14.5" width="12" height="24.5" rx="6" fill="#141821" stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 12} cy={20.2} r={3.8} ring="#374151" />
            <circle cx={bodyX + 12} cy={26.8} r="1.6" fill="#FEF3C7" />
            <CameraLens cx={bodyX + 12} cy={33.3} r={3.8} ring="#374151" />
          </g>
        )}

        {spec.layout === 'single-lens' && (
          <g>
            <CameraLens cx={bodyX + 11.5} cy={20.5} r={5} ring={spec.islandStroke} />
            <circle cx={bodyX + 11.5} cy={29.8} r="2" fill="#FEF3C7" stroke={spec.islandStroke} strokeWidth="0.6" />
          </g>
        )}

        {spec.layout === 'ipad' && (
          <g>
            <rect x={bodyX + 4.5} y="13.5" width="18" height="18" rx="5" fill={spec.islandFill} stroke={spec.islandStroke} strokeWidth="1" />
            <CameraLens cx={bodyX + 10.5} cy={19.5} r={3.8} ring={spec.islandStroke} />
            <circle cx={bodyX + 17.5} cy={25.5} r="1.7" fill="#FEF3C7" />
          </g>
        )}

        {spec.layout === 'android-triple' && (
          <g>
            <CameraLens cx={bodyX + 11} cy={19.5} r={4.2} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 11} cy={29.8} r={4.2} ring={spec.islandStroke} />
            <CameraLens cx={bodyX + 11} cy={40.1} r={4.2} ring={spec.islandStroke} />
            <circle cx={bodyX + 20} cy={24.5} r="1.8" fill="#FEF3C7" />
          </g>
        )}
      </svg>
    </div>
  );
};
