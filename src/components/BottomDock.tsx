import React from 'react';
import { Home, Shield, SlidersHorizontal, Store, Swords, Trophy, User } from 'lucide-react';
import { NavTab } from '../types/league';
import { useLeague } from '../context/LeagueContext';

interface BottomDockProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  unreadOffersCount?: number;
  pendingMatchesCount?: number;
}

interface DockItem {
  id: NavTab;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function BottomDock({
  activeTab,
  onSelectTab,
  unreadOffersCount = 0,
  pendingMatchesCount = 0,
}: BottomDockProps) {
  const { authUser, userRole } = useLeague();

  const isControlRole = Boolean(
    authUser &&
      (userRole === 'SUPER_ADMIN' ||
        userRole === 'LEAGUE_ADMIN' ||
        userRole === 'CLUB_MANAGER' ||
        userRole === 'CAPTAIN' ||
        userRole === 'MODERATOR')
  );

  const dockItems: DockItem[] = [
    { id: 'arena', label: 'Home', icon: Home },
    { id: 'my-club', label: 'Club', icon: Shield },
    { id: 'tournaments', label: 'Tournament', icon: Trophy },
    isControlRole
      ? { id: 'admin', label: 'Control Panel', shortLabel: 'Control', icon: SlidersHorizontal }
      : { id: 'my-matches', label: 'My Match', icon: Swords },
    { id: 'market', label: 'Market', icon: Store },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <nav
      aria-label="Primary bottom navigation"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-0.75rem)] max-w-2xl"
    >
      <div className="nm-flat rounded-[2.5rem] border-2 border-white/50 dark:border-white/15 p-1.5 grid grid-cols-6 gap-0.5 sm:gap-1">
        {dockItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const badgeCount =
            item.id === 'my-club'
              ? unreadOffersCount
              : item.id === 'my-matches'
              ? pendingMatchesCount
              : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center py-2.5 px-1 rounded-[2rem] transition-all duration-150 cursor-pointer active:scale-95 ${
                isActive
                  ? 'nm-inset text-indigo-600 dark:text-[#ff7a45]'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <div className="relative">
                <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                {badgeCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-500 text-slate-950 text-[8.5px] font-black flex items-center justify-center tabular-nums shadow-sm">
                    {badgeCount}
                  </span>
                )}
              </div>
              <span className="mt-1 text-[8px] sm:text-[9.5px] font-black uppercase tracking-tight sm:tracking-wider leading-none whitespace-nowrap">
                {item.shortLabel ? (
                  <>
                    <span className="sm:hidden">{item.shortLabel}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="mt-1 w-1.5 h-1.5 rounded-full bg-[#6366f1] shadow-[0_0_8px_#6366f1] dark:bg-[#ff7a45] dark:shadow-[0_0_10px_#ff7a45]"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
