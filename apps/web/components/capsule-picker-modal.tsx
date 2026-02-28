'use client';

import { useEffect, useMemo, useState } from 'react';
import { CapsuleSummary } from '../lib/types';
import { Modal } from './modal';

type CapsulePickerModalProps = {
  open: boolean;
  capsules: CapsuleSummary[];
  loading?: boolean;
  onClose: () => void;
  onSelectMany: (capsules: CapsuleSummary[]) => Promise<void>;
};

export function CapsulePickerModal({
  open,
  capsules,
  loading = false,
  onClose,
  onSelectMany,
}: CapsulePickerModalProps) {
  const [query, setQuery] = useState('');
  const [selectedCapsuleIds, setSelectedCapsuleIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedCapsuleIds([]);
  }, [open]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return capsules;
    return capsules.filter((capsule) => capsule.title.toLowerCase().includes(term));
  }, [capsules, query]);

  const selectedCapsules = useMemo(
    () => capsules.filter((capsule) => selectedCapsuleIds.includes(capsule.id)),
    [capsules, selectedCapsuleIds],
  );

  const toggleCapsule = (capsuleId: string) => {
    setSelectedCapsuleIds((current) => (
      current.includes(capsuleId)
        ? current.filter((id) => id !== capsuleId)
        : [...current, capsuleId]
    ));
  };

  const selectAllFiltered = () => {
    setSelectedCapsuleIds((current) => {
      const next = new Set(current);
      for (const capsule of filtered) {
        next.add(capsule.id);
      }
      return [...next];
    });
  };

  const clearSelection = () => {
    setSelectedCapsuleIds([]);
  };

  return (
    <Modal
      footer={(
        <>
          <button
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-200 transition hover:bg-slate-800"
            onClick={clearSelection}
            type="button"
          >
            Clear
          </button>
          <button
            className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
            disabled={loading || selectedCapsuleIds.length === 0}
            onClick={() => void onSelectMany(selectedCapsules)}
            type="button"
          >
            {loading ? 'Adding...' : `Add to ${selectedCapsuleIds.length} capsule${selectedCapsuleIds.length === 1 ? '' : 's'}`}
          </button>
        </>
      )}
      open={open}
      onClose={onClose}
      title="Add to Capsule"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className="text-sm text-slate-300" htmlFor="capsule-search">
            Search capsule
          </label>
          <button
            className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-200 transition hover:bg-slate-800 disabled:opacity-60"
            disabled={filtered.length === 0}
            onClick={selectAllFiltered}
            type="button"
          >
            Select all results
          </button>
        </div>
        <input
          id="capsule-search"
          className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Type capsule name..."
          value={query}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-4 text-sm text-slate-400">
          No capsule matches this search.
        </p>
      ) : (
        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {filtered.map((capsule) => (
            <button
              key={capsule.id}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                selectedCapsuleIds.includes(capsule.id)
                  ? 'border-teal-500/50 bg-teal-500/10'
                  : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
              }`}
              onClick={() => toggleCapsule(capsule.id)}
              type="button"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{capsule.title}</p>
                <p className="truncate text-xs text-slate-400">{capsule.description || 'No description'}</p>
              </div>
              <div className={`h-4 w-4 rounded border ${selectedCapsuleIds.includes(capsule.id) ? 'border-teal-300 bg-teal-400' : 'border-slate-600'}`} />
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
