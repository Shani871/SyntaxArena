import React, { useEffect, useState } from 'react';
import {
  BarChart2,
  BookOpen,
  Boxes,
  BrainCircuit,
  Briefcase,
  Code,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  LibraryBig,
  LogOut,
  Menu,
  Settings,
  Sword,
  Swords,
  User,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { GameMode } from '../types';
import { BrandMark } from './BrandMark';
import { useAuth } from './AuthContext';

interface NavbarProps {
  currentMode: GameMode;
  setMode: (mode: GameMode) => void;
}

interface NavItem {
  mode: GameMode;
  icon: LucideIcon;
  label: string;
}

const navSections: { title: string; items: NavItem[] }[] = [
  {
    title: 'Overview',
    items: [
      { mode: GameMode.HOME, icon: Home, label: 'Home' },
      { mode: GameMode.DASHBOARD, icon: LayoutDashboard, label: 'Dashboard' },
    ],
  },
  {
    title: 'Compete',
    items: [
      { mode: GameMode.PRACTICE, icon: Code, label: 'Practice' },
      { mode: GameMode.ARENA, icon: Swords, label: 'Arena' },
      { mode: GameMode.BATTLE, icon: Sword, label: 'Battle' },
      { mode: GameMode.APTITUDE, icon: BrainCircuit, label: 'Aptitude' },
      { mode: GameMode.LEADERBOARD, icon: BarChart2, label: 'Leaderboard' },
    ],
  },
  {
    title: 'Learn',
    items: [
      { mode: GameMode.VISUALIZER, icon: BookOpen, label: 'Visualizer' },
      { mode: GameMode.PLAYGROUND, icon: Boxes, label: 'Playground' },
      { mode: GameMode.TUTORIALS, icon: GraduationCap, label: 'Tutorials' },
      { mode: GameMode.DOCS, icon: LibraryBig, label: 'Docs' },
    ],
  },
  {
    title: 'Career',
    items: [
      { mode: GameMode.JOBS, icon: Briefcase, label: 'Jobs' },
      { mode: GameMode.RESUME_BUILDER, icon: FileText, label: 'Resume' },
    ],
  },
];

/** Battle and assessment share one screen, so either highlights "Battle". */
const isActive = (item: GameMode, current: GameMode) =>
  item === current || (item === GameMode.BATTLE && current === GameMode.ASSESSMENT);

const NavButton: React.FC<{ item: NavItem; active: boolean; onSelect: (mode: GameMode) => void }> = ({
  item,
  active,
  onSelect,
}) => {
  const Icon = item.icon;
  return (
    <button
      onClick={() => onSelect(item.mode)}
      aria-current={active ? 'page' : undefined}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        active ? 'bg-white/[0.07] text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
      }`}
    >
      <Icon size={17} className={active ? 'text-sky-300' : 'text-slate-500'} />
      <span className="truncate">{item.label}</span>
    </button>
  );
};

export const Navbar: React.FC<NavbarProps> = ({ currentMode, setMode }) => {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Account';
  const initials = displayName.slice(0, 2).toUpperCase();

  const select = (mode: GameMode) => {
    setMode(mode);
    setMobileOpen(false);
  };

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const navigation = (
    <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4 no-scrollbar">
      {navSections.map((section) => (
        <div key={section.title}>
          <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">{section.title}</p>
          <div className="space-y-0.5">
            {section.items.map((item) => (
              <NavButton key={item.mode} item={item} active={isActive(item.mode, currentMode)} onSelect={select} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  const accountArea = (
    <div className="border-t border-white/[0.06] p-3">
      <div className="space-y-0.5">
        <NavButton item={{ mode: GameMode.PROFILE, icon: User, label: 'Profile' }} active={currentMode === GameMode.PROFILE} onSelect={select} />
        <NavButton item={{ mode: GameMode.SETTINGS, icon: Settings, label: 'Settings' }} active={currentMode === GameMode.SETTINGS} onSelect={select} />
      </div>
      <div className="mt-3 flex items-center gap-3 rounded-lg px-3 py-2">
        {user?.photoURL ? (
          <img src={user.photoURL} alt="" className="h-8 w-8 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/15 text-xs font-semibold text-sky-200">
            {initials}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{displayName}</p>
          {user?.email && <p className="truncate text-xs text-slate-500">{user.email}</p>}
        </div>
        <button
          onClick={() => logout()}
          className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-white"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut size={16} />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="z-40 hidden h-full w-60 shrink-0 flex-col border-r border-white/[0.06] bg-slate-950 md:flex">
        <button onClick={() => select(GameMode.HOME)} className="px-5 pb-2 pt-5 text-left" aria-label="SyntaxArena home">
          <BrandMark />
        </button>
        {navigation}
        {accountArea}
      </aside>

      {/* Mobile top bar */}
      <header className="z-40 flex h-14 shrink-0 items-center justify-between border-b border-white/[0.06] bg-slate-950 px-4 md:hidden">
        <button onClick={() => select(GameMode.HOME)} aria-label="SyntaxArena home">
          <BrandMark compact />
        </button>
        <button
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-2 text-slate-300 hover:bg-white/[0.06]"
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
        >
          <Menu size={20} />
        </button>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm animate-fade-in" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-white/10 bg-slate-950 animate-slide-in-left">
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <BrandMark />
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white"
                aria-label="Close navigation"
              >
                <X size={18} />
              </button>
            </div>
            {navigation}
            {accountArea}
          </div>
        </div>
      )}
    </>
  );
};
