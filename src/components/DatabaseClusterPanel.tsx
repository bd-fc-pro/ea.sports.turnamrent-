import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  HardDrive,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useLeague } from '../context/LeagueContext';
import {
  DatabaseShardDomain,
  DatabaseShardMode,
  DatabaseShardRecord,
  DatabaseShardStatus,
} from '../types/infrastructure';
import { PRIMARY_FIREBASE_CONFIG } from '../lib/firebase';
import { Button, StatusBadge, SurfaceCard } from './ui/Primitives';

const DOMAIN_OPTIONS: Array<{ value: DatabaseShardDomain; label: string }> = [
  { value: 'LEAGUES', label: 'Leagues & Standings' },
  { value: 'TRANSFERS', label: 'Transfer Market & Bids' },
  { value: 'MATCHES', label: 'Match Logs & Stats' },
  { value: 'ARCHIVE', label: 'Season Archive' },
  { value: 'CUSTOM', label: 'Custom Shard' },
];

export function DatabaseClusterPanel() {
  const {
    shards,
    activeShard,
    syncLoader,
    canManageSystem,
    cloudBusy,
    switchActiveShard,
    addDatabaseShard,
    toggleShardStatus,
    deleteDatabaseShard,
    testShardConnection,
    forceRefreshFromCloud,
  } = useLeague();

  const [showAddForm, setShowAddForm] = useState(false);
  const [shardId, setShardId] = useState('');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState<DatabaseShardDomain>('LEAGUES');
  const [mode, setMode] = useState<DatabaseShardMode>('SAME_PROJECT_NAMED_DB');
  const [databaseId, setDatabaseId] = useState('');
  const [projectId, setProjectId] = useState(PRIMARY_FIREBASE_CONFIG.projectId);
  const [apiKey, setApiKey] = useState('');
  const [authDomain, setAuthDomain] = useState('');
  const [appId, setAppId] = useState('');
  const [region, setRegion] = useState('asia-southeast1');
  const [priority, setPriority] = useState(10);
  const [submitting, setSubmitting] = useState(false);

  const [pingResults, setPingResults] = useState<
    Record<string, { reachable: boolean; latencyMs: number; note: string }>
  >({});
  const [pingingId, setPingingId] = useState<string | null>(null);

  const handlePing = async (shard: DatabaseShardRecord) => {
    setPingingId(shard.shardId);
    try {
      const res = await testShardConnection(shard);
      setPingResults((prev) => ({ ...prev, [shard.shardId]: res }));
    } finally {
      setPingingId(null);
    }
  };

  const handleAddShard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shardId.trim() || !name.trim() || !databaseId.trim()) return;
    setSubmitting(true);
    try {
      const ok = await addDatabaseShard({
        shardId: shardId.trim(),
        name: name.trim(),
        domain,
        mode,
        status: 'ACTIVE',
        databaseId: databaseId.trim(),
        projectId: (projectId || PRIMARY_FIREBASE_CONFIG.projectId).trim(),
        apiKey: mode === 'EXTERNAL_PROJECT' ? apiKey.trim() : undefined,
        authDomain: mode === 'EXTERNAL_PROJECT' ? authDomain.trim() : undefined,
        appId: mode === 'EXTERNAL_PROJECT' ? appId.trim() : undefined,
        region: region.trim() || 'asia-southeast1',
        priority,
      });
      if (ok) {
        setShardId('');
        setName('');
        setDatabaseId('');
        setApiKey('');
        setAuthDomain('');
        setAppId('');
        setShowAddForm(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const statusTone = (status: DatabaseShardStatus) => {
    if (status === 'ACTIVE') return 'emerald';
    if (status === 'READ_ONLY') return 'amber';
    return 'slate';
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
              Active Shard
            </div>
            <div className="text-sm font-black uppercase text-indigo-600 dark:text-[#ff7a45] mt-1 truncate">
              {activeShard.name}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {activeShard.shardId}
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

      {/* Multi-Firestore Shard Registry */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl nm-chip-btn flex items-center justify-center text-emerald-600 dark:text-emerald-300">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Multi-Database Cluster ({shards.length} Shards)
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                Connected Firestore Shards
              </h2>
            </div>
          </div>

          {canManageSystem && (
            <Button
              size="sm"
              variant={showAddForm ? 'outline' : 'primary'}
              onClick={() => setShowAddForm((prev) => !prev)}
            >
              <Plus className="w-4 h-4" />
              {showAddForm ? 'Close Form' : 'Connect New DB'}
            </Button>
          )}
        </div>

        {/* Add New Database Shard Form (Super Admin Only) */}
        {showAddForm && canManageSystem && (
          <form
            onSubmit={handleAddShard}
            className="nm-inset rounded-[1.75rem] p-5 space-y-4 border border-indigo-400/25"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
                Register Additional Firestore Database
              </h3>
              <StatusBadge tone="indigo">Multi-DB Router</StatusBadge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Shard ID (Slug)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. transfers-asia-01"
                  value={shardId}
                  onChange={(e) => setShardId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Transfer Market Shard"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Domain Role
                </label>
                <select
                  value={domain}
                  onChange={(e) => setDomain(e.target.value as DatabaseShardDomain)}
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                >
                  {DOMAIN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Connection Mode
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as DatabaseShardMode)}
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                >
                  <option value="SAME_PROJECT_NAMED_DB">Same Project Named DB</option>
                  <option value="EXTERNAL_PROJECT">External Firebase Project</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Firestore Database ID
                </label>
                <input
                  type="text"
                  required
                  placeholder="(default) or named-db-id"
                  value={databaseId}
                  onChange={(e) => setDatabaseId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Firebase Project ID
                </label>
                <input
                  type="text"
                  required
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono font-bold"
                />
              </div>
            </div>

            {mode === 'EXTERNAL_PROJECT' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200/70 dark:border-white/10">
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Web API Key
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="AIza..."
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Auth Domain
                  </label>
                  <input
                    type="text"
                    placeholder="project-id.firebaseapp.com"
                    value={authDomain}
                    onChange={(e) => setAuthDomain(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    App ID
                  </label>
                  <input
                    type="text"
                    placeholder="1:...:web:..."
                    value={appId}
                    onChange={(e) => setAppId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Cloud Region
                </label>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Priority (Lower = Higher)
                </label>
                <input
                  type="number"
                  min={2}
                  max={100}
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value) || 10)}
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="submit" size="sm" variant="success" disabled={submitting}>
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Registering...' : 'Save Shard to Cluster'}
              </Button>
            </div>
          </form>
        )}

        {/* Shards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shards.map((shard) => {
            const isActive = shard.shardId === activeShard.shardId;
            const ping = pingResults[shard.shardId];
            return (
              <div
                key={shard.shardId}
                className={`rounded-[1.5rem] p-4 border transition-all space-y-3 ${
                  isActive
                    ? 'bg-indigo-500/8 dark:bg-[#ff7a45]/10 border-indigo-400/50 dark:border-[#ff7a45]/50'
                    : 'nm-inset border-slate-200/70 dark:border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Server className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45] shrink-0" />
                      <span className="text-sm font-black uppercase italic text-slate-900 dark:text-white truncate">
                        {shard.name}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
                      {shard.projectId} / {shard.databaseId}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge tone={statusTone(shard.status)}>{shard.status}</StatusBadge>
                    {isActive && <StatusBadge tone="indigo">Routed</StatusBadge>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span>Domain: {shard.domain}</span>
                  <span>·</span>
                  <span>{shard.mode === 'EXTERNAL_PROJECT' ? 'External Project' : 'Same Project DB'}</span>
                  {shard.region && (
                    <>
                      <span>·</span>
                      <span>{shard.region}</span>
                    </>
                  )}
                </div>

                {ping && (
                  <div
                    className={`text-[11px] font-mono px-3 py-1.5 rounded-xl ${
                      ping.reachable
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {ping.reachable ? 'ONLINE' : 'OFFLINE'} ({ping.latencyMs}ms) — {ping.note}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!isActive && shard.status !== 'STANDBY' && (
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() => switchActiveShard(shard.shardId)}
                    >
                      Route Here
                    </Button>
                  )}

                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={pingingId === shard.shardId}
                    onClick={() => handlePing(shard)}
                  >
                    <Activity className="w-3.5 h-3.5" />
                    {pingingId === shard.shardId ? 'Testing...' : 'Ping'}
                  </Button>

                  {canManageSystem && !shard.isBuiltInPrimary && (
                    <>
                      <select
                        value={shard.status}
                        aria-label={`Status for ${shard.name}`}
                        onChange={(e) =>
                          toggleShardStatus(shard.shardId, e.target.value as DatabaseShardStatus)
                        }
                        className="h-8 px-2.5 rounded-xl nm-input text-[10px] font-black uppercase cursor-pointer"
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="READ_ONLY">READ ONLY</option>
                        <option value="STANDBY">STANDBY</option>
                      </select>

                      <Button
                        size="xs"
                        variant="danger"
                        onClick={() => deleteDatabaseShard(shard.shardId)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SurfaceCard>
    </div>
  );
}
