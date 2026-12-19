/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { NavTab } from './types/league';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { LeagueProvider, useLeague } from './context/LeagueContext';
import { TournamentProvider, useTournaments } from './context/TournamentContext';
import { TopNav } from './components/TopNav';
import { BottomDock } from './components/BottomDock';
import { ToastStack } from './components/ToastStack';
import { FloatingAlertBanner } from './components/FloatingAlertBanner';
import { AuthModal } from './components/AuthModal';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { CreateTournamentModal } from './components/CreateTournamentModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ArenaHomeView } from './views/ArenaHomeView';
import { TournamentsView } from './views/TournamentsView';
import { MyMatchesView } from './views/MyMatchesView';
import { StandingsView } from './views/StandingsView';
import { TransferMarketView } from './views/TransferMarketView';
import { MyClubView } from './views/MyClubView';
import { AdminPanelView } from './views/AdminPanelView';
import { ProfileView } from './views/ProfileView';

function LeagueShell() {
  const { state, userClub, canManageSystem, pushToast } = useLeague();
  const {
    myMatches,
    allClubTies,
    tieBoardsById,
    selectedTournamentId,
    closeTournamentHub,
  } = useTournaments();
  const [activeTab, setActiveTab] = useState<NavTab>('arena');
  const [preselectedMatchId, setPreselectedMatchId] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === 'admin' && !canManageSystem) {
      setActiveTab('arena');
    }
  }, [activeTab, canManageSystem]);

  // Whenever any view opens a tournament, seamlessly transition into the full-screen Tournaments section
  useEffect(() => {
    if (selectedTournamentId) {
      setActiveTab('tournaments');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [selectedTournamentId]);

  const unreadOffersCount = state.offers.filter(
    (o) => o.toClubId === userClub.id && o.status === 'PENDING'
  ).length;

  const pendingBoardCount = allClubTies.reduce((sum, tie) => {
    const boards = tieBoardsById[tie.id] || [];
    return (
      sum +
      boards.filter(
        (b) => b.status === 'scheduled' || b.status === 'reported' || b.status === 'disputed'
      ).length
    );
  }, 0);

  const pendingMatchesCount =
    myMatches.filter(
      (m) => m.status === 'scheduled' || m.status === 'reported' || m.status === 'disputed'
    ).length + pendingBoardCount;

  const handleNavigate = (tab: NavTab, matchId?: string) => {
    if (tab === 'admin' && !canManageSystem) {
      pushToast('error', 'Control Panel access is restricted to Master Admin.');
      return;
    }
    if (selectedTournamentId) {
      closeTournamentHub();
    }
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
        <FloatingAlertBanner />

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
          >
            {activeTab === 'arena' && <ArenaHomeView onNavigate={handleNavigate} />}
            {activeTab === 'tournaments' && <TournamentsView />}
            {activeTab === 'my-matches' && <MyMatchesView />}
            {activeTab === 'standings' && <StandingsView onNavigate={handleNavigate} />}
            {activeTab === 'market' && <TransferMarketView onNavigate={handleNavigate} />}
            {activeTab === 'my-club' && <MyClubView onNavigate={handleNavigate} />}
            {activeTab === 'admin' && (
              <AdminPanelView
                preselectedMatchId={preselectedMatchId}
                onClearPreselectedMatch={() => setPreselectedMatchId(null)}
              />
            )}
            {activeTab === 'profile' && <ProfileView onNavigate={handleNavigate} />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Floating Centered Pill Bottom Navigation Bar */}
      <BottomDock
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        unreadOffersCount={unreadOffersCount}
        pendingMatchesCount={pendingMatchesCount}
      />

      {/* Modals & Drawers */}
      <AuthModal />
      <ProfileSetupModal />
      <CreateTournamentModal />

      {/* Opaque Dual-Mode Toast Notifications & Offline Indicator */}
      <OfflineIndicator />
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LeagueProvider>
          <TournamentProvider>
            <LeagueShell />
          </TournamentProvider>
        </LeagueProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
