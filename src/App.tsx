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
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { H2HCompareModal } from './components/H2HCompareModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ArenaHomeView } from './views/ArenaHomeView';
import { TournamentsView } from './views/TournamentsView';
import { MyMatchesView } from './views/MyMatchesView';
import { StandingsView } from './views/StandingsView';
import { TransferMarketView } from './views/TransferMarketView';
import { MyClubView } from './views/MyClubView';
import { AdminPanelView } from './views/AdminPanelView';
import { ProfileView } from './views/ProfileView';
import { clearDeepLinkParams, parseCurrentDeepLink } from './utils/deepLinks';

function LeagueShell() {
  const { state, userClub, canManageSystem, pushToast, setUserClubId } = useLeague();
  const {
    myMatches,
    allClubTies,
    tieBoardsById,
    allTournaments,
    selectedTournamentId,
    openTournamentHub,
    closeTournamentHub,
  } = useTournaments();
  const [activeTab, setActiveTab] = useState<NavTab>('arena');
  const [preselectedMatchId, setPreselectedMatchId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [h2hOpen, setH2hOpen] = useState(false);
  const [deepLinkHandled, setDeepLinkHandled] = useState(false);

  useEffect(() => {
    if (activeTab === 'admin' && !canManageSystem) {
      setActiveTab('arena');
    }
  }, [activeTab, canManageSystem]);

  // Global Ctrl+K / Cmd+K Quick Search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Resolve incoming shareable deep links (?tournament=, ?club=, ?player=, ?tab=)
  useEffect(() => {
    if (deepLinkHandled) return;
    const parsed = parseCurrentDeepLink();
    const hasAny = Boolean(
      parsed.tab || parsed.clubId || parsed.playerId || parsed.tournamentId || parsed.matchCode
    );
    if (!hasAny) {
      setDeepLinkHandled(true);
      return;
    }

    if (parsed.tournamentId) {
      const targetCup = allTournaments.find(
        (t) => t.id === parsed.tournamentId || t.shortCode.toLowerCase() === parsed.tournamentId?.toLowerCase()
      );
      if (targetCup) {
        openTournamentHub(targetCup.id);
        setActiveTab('tournaments');
        clearDeepLinkParams();
        setDeepLinkHandled(true);
        return;
      }
      // Wait for tournaments stream if still loading
      if (allTournaments.length === 0) return;
    }

    if (parsed.clubId) {
      const foundClub = state.clubs.find(
        (c) => c.id === parsed.clubId || c.shortCode.toLowerCase() === parsed.clubId?.toLowerCase()
      );
      if (foundClub) {
        setUserClubId(foundClub.id);
        setActiveTab('my-club');
      }
    } else if (parsed.playerId) {
      const foundPlayer = state.players.find((p) => p.id === parsed.playerId);
      if (foundPlayer?.clubId) {
        setUserClubId(foundPlayer.clubId);
        setActiveTab('my-club');
      } else {
        setActiveTab('market');
      }
    } else if (parsed.tab) {
      if (parsed.tab === 'admin' && !canManageSystem) {
        setActiveTab('arena');
      } else {
        setActiveTab(parsed.tab);
      }
    }

    clearDeepLinkParams();
    setDeepLinkHandled(true);
  }, [
    allTournaments,
    canManageSystem,
    deepLinkHandled,
    openTournamentHub,
    setUserClubId,
    state.clubs,
    state.players,
  ]);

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
      <TopNav
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenH2H={() => setH2hOpen(true)}
      />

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
            {activeTab === 'standings' && (
              <StandingsView onNavigate={handleNavigate} onOpenH2H={() => setH2hOpen(true)} />
            )}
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
      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectClub={(clubId) => {
          setUserClubId(clubId);
          handleNavigate('my-club');
        }}
        onSelectPlayer={(_playerId, clubId) => {
          if (clubId) {
            setUserClubId(clubId);
            handleNavigate('my-club');
          } else {
            handleNavigate('market');
          }
        }}
        onSelectTournament={(tournamentId) => {
          openTournamentHub(tournamentId);
          setActiveTab('tournaments');
        }}
        onNavigateTab={(tab) => handleNavigate(tab)}
      />
      <H2HCompareModal open={h2hOpen} onClose={() => setH2hOpen(false)} />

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
