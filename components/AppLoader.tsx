import React from 'react';

interface AppLoaderProps {
  label?: string;
}

export const AppLoader: React.FC<AppLoaderProps> = ({ label = 'Loading' }) => {
  return (
    <div className="flex h-full min-h-[240px] w-full items-center justify-center px-6" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
        <p className="text-sm font-medium text-slate-400">{label}…</p>
      </div>
    </div>
  );
};
