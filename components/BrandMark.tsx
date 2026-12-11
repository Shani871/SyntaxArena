import React, { useId } from 'react';

interface BrandMarkProps {
  compact?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ compact = false }) => {
  const gradientId = useId();

  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-900">
        <svg width="20" height="20" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M50 10L89 32.5V77.5L50 100L11 77.5V32.5L50 10Z" stroke={`url(#${gradientId})`} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M35 48L22 58L35 68" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M65 48L78 58L65 68" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M48 73L57 34" stroke="#38bdf8" strokeWidth="7" strokeLinecap="round" />
          <defs>
            <linearGradient id={gradientId} x1="10" y1="10" x2="90" y2="90" gradientUnits="userSpaceOnUse">
              <stop stopColor="#38bdf8" />
              <stop offset="1" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {!compact && <span className="text-[15px] font-semibold tracking-tight text-white">SyntaxArena</span>}
    </div>
  );
};
