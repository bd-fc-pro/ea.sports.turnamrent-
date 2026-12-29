import React, { useMemo, useState } from 'react';
import { Check, Images, Search, Sparkles, X } from 'lucide-react';
import {
  PLAYER_PHOTO_GALLERY,
  extractGalleryPhotoId,
  getGalleryPhotoSrc,
  toGalleryPhotoRef,
  type PlayerGalleryPhoto,
} from '../data/playerPhotoGallery';

interface PlayerPhotoGalleryPickerProps {
  /** Currently assigned photoUrl or gallery ref (e.g. "gallery:PLR-001") */
  value: string | null | undefined;
  /** Called with compact ref ("gallery:PLR-001") when a photo is selected */
  onSelect: (galleryRef: string, photo: PlayerGalleryPhoto) => void;
  /** Optional clear callback when user removes gallery assignment */
  onClear?: () => void;
  /** Compact inline style for tighter modals */
  compact?: boolean;
}

export const PlayerPhotoGalleryPicker: React.FC<PlayerPhotoGalleryPickerProps> = ({
  value,
  onSelect,
  onClear,
  compact = false,
}) => {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(true);

  const selectedId = extractGalleryPhotoId(value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PLAYER_PHOTO_GALLERY;
    return PLAYER_PHOTO_GALLERY.filter(
      (item) =>
        item.id.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        (item.tag && item.tag.toLowerCase().includes(q))
    );
  }, [query]);

  return (
    <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Images className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-700 dark:text-indigo-300">
            Local Player Photo Gallery
          </span>
          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200">
            {PLAYER_PHOTO_GALLERY.length} HD
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedId && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[9px] font-mono font-black">
              ID: {selectedId}
              {onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  title="Clear gallery photo"
                  className="hover:text-rose-600 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
          >
            {expanded ? 'Hide' : 'Browse'}
          </button>
        </div>
      </div>

      <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-relaxed flex items-center gap-1">
        <Sparkles className="w-3 h-3 text-indigo-500 shrink-0" />
        Only the compact Photo ID is saved in the database — full HD image loads directly from the local gallery.
      </p>

      {expanded && (
        <div className="space-y-2.5">
          {PLAYER_PHOTO_GALLERY.length > 4 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by Photo ID (e.g. PLR-001) or name..."
                className="w-full nm-inset pl-8 pr-3 py-1.5 rounded-lg text-[11px] font-medium text-slate-800 dark:text-slate-100 outline-none"
              />
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="py-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
              No gallery photo matches &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div
              className={`grid gap-2 max-h-56 overflow-y-auto pr-0.5 ${
                compact ? 'grid-cols-3 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'
              }`}
            >
              {filtered.map((photo) => {
                const isSelected = selectedId === photo.id.toUpperCase();
                const src = getGalleryPhotoSrc(photo);
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => onSelect(toGalleryPhotoRef(photo.id), photo)}
                    className={`group relative rounded-xl overflow-hidden text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500 ring-2 ring-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/30'
                        : 'border-slate-200 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-400 bg-white/80 dark:bg-slate-900/70'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full bg-slate-900 overflow-hidden relative">
                      <img
                        src={src}
                        alt={photo.label}
                        loading="lazy"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 backdrop-blur-sm text-[9px] font-mono font-black text-white tracking-wide">
                        {photo.id}
                      </span>
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="px-2 py-1.5">
                      <div className="text-[10px] font-bold text-slate-800 dark:text-slate-100 truncate">
                        {photo.label}
                      </div>
                      {photo.tag && (
                        <div className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
                          {photo.tag}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface PlayerPhotoGalleryModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  value: string | null | undefined;
  onSelect: (galleryRef: string, photo: PlayerGalleryPhoto) => void;
  onClear?: () => void;
  onClose: () => void;
}

export const PlayerPhotoGalleryModal: React.FC<PlayerPhotoGalleryModalProps> = ({
  open,
  title = 'Select Player Photo from Gallery',
  subtitle = 'Choose a local HD portrait. Only its compact Photo ID is saved in Firestore.',
  value,
  onSelect,
  onClear,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const selectedId = extractGalleryPhotoId(value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PLAYER_PHOTO_GALLERY;
    return PLAYER_PHOTO_GALLERY.filter(
      (item) =>
        item.id.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        (item.tag && item.tag.toLowerCase().includes(q))
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl nm-raised rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Images className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                {title}
              </h3>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg nm-button flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
            aria-label="Close gallery modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by Photo ID (e.g. PLR-001) or label..."
              className="w-full nm-inset pl-9 pr-3 py-2 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 outline-none"
            />
          </div>
          {selectedId && onClear && (
            <button
              type="button"
              onClick={() => {
                onClear();
                onClose();
              }}
              className="px-3 py-2 rounded-xl nm-button text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 cursor-pointer"
            >
              Clear ({selectedId})
            </button>
          )}
        </div>

        <div className="overflow-y-auto flex-1 pr-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No photo matches &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {filtered.map((photo) => {
                const isSelected = selectedId === photo.id.toUpperCase();
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => {
                      onSelect(toGalleryPhotoRef(photo.id), photo);
                      onClose();
                    }}
                    className={`group rounded-xl overflow-hidden text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500 ring-2 ring-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/30'
                        : 'border-slate-200 dark:border-slate-700/80 hover:border-indigo-400 bg-white/80 dark:bg-slate-900/70'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full bg-slate-900 overflow-hidden relative">
                      <img
                        src={getGalleryPhotoSrc(photo)}
                        alt={photo.label}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-950/80 text-[10px] font-mono font-black text-white">
                        {photo.id}
                      </span>
                      {isSelected && (
                        <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="p-2">
                      <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                        {photo.label}
                      </div>
                      <div className="text-[9px] font-mono text-indigo-600 dark:text-indigo-400 truncate mt-0.5">
                        {toGalleryPhotoRef(photo.id)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
