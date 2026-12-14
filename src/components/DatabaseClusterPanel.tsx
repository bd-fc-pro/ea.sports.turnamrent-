import React, { useState } from 'react';
import { Activity, Database, HardDrive, RefreshCw, Server, Wifi } from 'lucide-react';
import { useLeague } from '../context/LeagueContext';
import { Button, StatusBadge, SurfaceCard } from './ui/Primitives';

export function DatabaseClusterPanel() {
  const {
    state,
    activeShard,
    syncLoader,
    cloudBusy,
    testShardConnection,
    forceRefreshFromCloud,
  } = useLeague();

  const [pingResult, setPingResult] = useState<{
    reachable: boolean;
    latencyMs: number;
    note: string;
  } | null>(null);
  const [pinging, setPinging] = useState(false);

  const handlePing = async () => {
    setPinging(true);
    try {
      const res = await testShardConnection(activeShard);
      setPingResult(res);
    } finally {
      setPinging(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Smart Offline Cache & Push-Driven Loader Diagnostics */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                Zero-Polling Delta Engine
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                Offline Cache & Push Loader
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge tone={syncLoader.listenerActive ? 'emerald' : 'amber'}>
              <Wifi className="w-3 h-3" />
              {syncLoader.listenerActive ? 'Push Listener Active' : 'Offline Cache Ready'}
            </StatusBadge>
            <Button
              size="xs"
              variant="secondary"
              disabled={cloudBusy}
              onClick={() => forceRefreshFromCloud()}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cloudBusy ? 'animate-spin' : ''}`} />
              Check Delta
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="nm-inset rounded-2xl p-4">
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Active Cache Layer
            </div>
            <div className="text-sm font-black uppercase text-slate-900 dark:text-white mt-1">
              {syncLoader.cacheSource.replace('_', ' ')}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              IndexedDB + LocalStorage
            </div>
          </div>

          <div className="nm-inset rounded-2xl p-4">
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Active Project
            </div>
            <div className="text-sm font-black uppercase text-indigo-600 dark:text-[#ff7a45] mt-1 truncate">
              {activeShard.projectId}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Single Primary DB
            </div>
          </div>

          <div className="nm-inset rounded-2xl p-4">
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Redundant Reads Saved
            </div>
            <div className="text-xl font-mono font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {syncLoader.avoidedReadsCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Served directly from cache
            </div>
          </div>

          <div className="nm-inset rounded-2xl p-4">
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Revision Counters
            </div>
            <div className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 mt-1.5 tabular-nums">
              C:{syncLoader.revisions.clubs} · P:{syncLoader.revisions.players} · M:{syncLoader.revisions.matches}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              O:{syncLoader.revisions.offers} · N:{syncLoader.revisions.news}
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* Primary Unified Firestore Database */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl nm-chip-btn flex items-center justify-center text-emerald-600 dark:text-emerald-300">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Unified Cloud Firestore
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                Primary Database ({activeShard.projectId})
              </h2>
            </div>
          </div>

          <Button size="sm" variant="secondary" disabled={pinging} onClick={handlePing}>
            <Activity className="w-3.5 h-3.5" />
            {pinging ? 'Testing...' : 'Test Connection'}
          </Button>
        </div>

        <div className="rounded-[1.5rem] p-5 border bg-indigo-500/8 dark:bg-[#ff7a45]/10 border-indigo-400/50 dark:border-[#ff7a45]/50 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45] shrink-0" />
                <span className="text-sm font-black uppercase italic text-slate-900 dark:text-white truncate">
                  {activeShard.name}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1 break-all">
                Project: {activeShard.projectId} · DB: {activeShard.databaseId}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <StatusBadge tone="emerald">ACTIVE</StatusBadge>
              <StatusBadge tone="indigo">All {state.clubs.length} Clubs</StatusBadge>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300">
            All clubs, squads, transfers, tournaments, matches, user profiles, and roles are stored directly on{' '}
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {activeShard.projectId}
            </span>
            . Multi-database sharding is currently disabled.
          </p>

          {pingResult && (
            <div
              className={`text-[11px] font-mono px-3 py-2 rounded-xl ${
                pingResult.reachable
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-300'
              }`}
            >
              {pingResult.reachable ? 'ONLINE' : 'OFFLINE'} ({pingResult.latencyMs}ms) — {pingResult.note}
            </div>
          )}
        </div>
      </SurfaceCard>
    </div>
  );
}
