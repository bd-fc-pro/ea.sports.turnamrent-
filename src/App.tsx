/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { NavTab } from './types/league';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { LeagueProvider, useLeague } from './context/LeagueContext';
import { TopNav } from './components/TopNav';
import { BottomDock } from './components/BottomDock';
import { ToastStack } from './components/ToastStack';
import { ArenaHomeView } from './views/ArenaHomeView';
import { StandingsView } from './views/StandingsView';
import { TransferMarketView } from './views/TransferMarketView';
import { MyClubView } from './views/MyClubView';
import { AdminPanelView } from './views/AdminPanelView';

function LeagueShell() {
  const { state, userClub } = useLeague();
  const [activeTab, setActiveTab] = useState<NavTab>('arena');
  const [preselectedMatchId, setPreselectedMatchId] = useState<string | null>(null);

  const unreadOffersCount = state.offers.filter(
    (o) => o.toClubId === userClub.id && o.status === 'PENDING'
  ).length;

  const handleNavigate = (tab: NavTab, matchId?: string) => {
    if (matchId) {
      setPreselectedMatchId(matchId);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-slate-50 flex flex-col">
      {/* Fixed Dual-Mode Ambient Background */}
      <div className="app-ambient-bg" aria-hidden="true" />

      {/* Floating Top Pill Header */}
      <TopNav activeTab={activeTab} onSelectTab={(tab) => handleNavigate(tab)} />

      {/* Main Content Container padded cleanly below floating header and above bottom dock */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-24 pb-28">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
          >
            {activeTab === 'arena' && <ArenaHomeView onNavigate={handleNavigate} />}
            {activeTab === 'standings' && <StandingsView onNavigate={handleNavigate} />}
            {activeTab === 'market' && <TransferMarketView onNavigate={handleNavigate} />}
            {activeTab === 'my-club' && <MyClubView onNavigate={handleNavigate} />}
            {activeTab === 'admin' && (
              <AdminPanelView
                preselectedMatchId={preselectedMatchId}
                onClearPreselectedMatch={() => setPreselectedMatchId(null)}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Floating Centered Pill Bottom Navigation Bar */}
      <BottomDock
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        unreadOffersCount={unreadOffersCount}
      />

      {/* Opaque Dual-Mode Toast Notifications */}
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LeagueProvider>
          <LeagueShell />
        </LeagueProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
