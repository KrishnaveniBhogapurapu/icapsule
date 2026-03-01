'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '../../components/app-shell';
import { CapsuleEditorModal } from '../../components/capsule-editor-modal';
import { api } from '../../lib/api';
import { CapsuleItem, CapsuleSummary, CreateCapsuleInput } from '../../lib/types';

const CapsuleFallbackCover = ({ hasItems }: { hasItems: boolean }) => (
  <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-br from-slate-800 via-slate-800/70 to-teal-950/50">
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(45,212,191,0.16),transparent_45%)]" />
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
      <svg aria-hidden className="h-10 w-10 text-slate-200/85" fill="none" viewBox="0 0 24 24">
        <path d="M8 3h6l5 5v12a1 1 0 0 1-1 1H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z" stroke="currentColor" strokeWidth="1.5" />
        <path d="M14 3v5h5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M9 12h6M9 15h6M9 18h4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      </svg>
      <p className="text-[11px] uppercase tracking-[0.16em] text-slate-200/80">
        {hasItems ? 'Resources Inside' : 'No Cover'}
      </p>
    </div>
  </div>
);

export default function DashboardPage() {
  const router = useRouter();

  const [capsules, setCapsules] = useState<CapsuleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<CapsuleSummary | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [editCoverCandidates, setEditCoverCandidates] = useState<Array<{ url: string; label?: string }>>([]);
  const [toast, setToast] = useState<string | null>(null);

  const sortedCapsules = useMemo(
    () => [...capsules].sort((a, b) => new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime()),
    [capsules],
  );

  const refreshCapsules = async () => {
    const data = await api.listCapsules();
    setCapsules(data);
  };

  const buildYoutubeThumbnail = (item: CapsuleItem) => {
    if (item.thumbnailUrl?.trim()) {
      return item.thumbnailUrl.trim();
    }

    if (item.videoId?.trim()) {
      return `https://img.youtube.com/vi/${item.videoId.trim()}/hqdefault.jpg`;
    }

    if (!item.sourceUrl) return '';

    try {
      const parsed = new URL(item.sourceUrl);
      if (parsed.hostname.includes('youtu.be')) {
        const id = parsed.pathname.replace(/\//g, '').trim();
        return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
      }
      if (parsed.hostname.includes('youtube.com')) {
        const id = parsed.searchParams.get('v')?.trim()
          || (parsed.pathname.startsWith('/embed/') ? parsed.pathname.replace('/embed/', '').trim() : '');
        return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
      }
      return '';
    } catch {
      return '';
    }
  };

  useEffect(() => {
    setLoading(true);
    void refreshCapsules().finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('create') === '1') {
      setCreateOpen(true);
    }
  }, []);

  useEffect(() => {
    const onOpenCreate = () => setCreateOpen(true);
    window.addEventListener('icapsule:create-capsule', onOpenCreate);
    return () => window.removeEventListener('icapsule:create-capsule', onOpenCreate);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const closeCreateModal = () => {
    setCreateOpen(false);
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('create') === '1') {
      router.replace('/dashboard');
    }
  };

  const createCapsule = async (input: CreateCapsuleInput) => {
    setSaving(true);
    try {
      await api.createCapsule(input);
      await refreshCapsules();
      closeCreateModal();
      setToast('Capsule created.');
    } finally {
      setSaving(false);
    }
  };

  const updateCapsule = async (input: CreateCapsuleInput) => {
    if (!editTarget) return;

    setSaving(true);
    try {
      await api.updateCapsule(editTarget.id, input);
      await refreshCapsules();
      setEditTarget(null);
      setEditCoverCandidates([]);
      setToast('Capsule updated.');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = async (capsule: CapsuleSummary) => {
    setEditTarget(capsule);
    setEditCoverCandidates([]);

    try {
      const itemList = await api.listItems(capsule.id);
      const next = itemList
        .filter((item) => item.type === 'youtube')
        .reduce<Array<{ url: string; label?: string }>>((acc, item) => {
          const thumbnail = buildYoutubeThumbnail(item);
          if (!thumbnail) return acc;
          acc.push({ url: thumbnail, label: item.title || undefined });
          return acc;
        }, []);

      const dedupe = new Map<string, { url: string; label?: string }>();
      for (const candidate of next) {
        if (!dedupe.has(candidate.url)) {
          dedupe.set(candidate.url, candidate);
        }
      }
      setEditCoverCandidates([...dedupe.values()]);
    } catch {
      setEditCoverCandidates([]);
    }
  };

  const uploadCapsuleCover = async (file: File) => {
    if (!editTarget) {
      throw new Error('Select a capsule first.');
    }

    setUploadingCover(true);
    try {
      const contentType = file.type || 'image/jpeg';
      const signed = await api.createCapsuleCoverUploadUrl(editTarget.id, {
        fileName: file.name,
        contentType,
        fileSize: file.size,
      });

      const response = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
        },
        body: file,
      });

      if (!response.ok) {
        throw new Error(`Failed to upload cover image: ${response.status}`);
      }

      return signed.fileUrl;
    } finally {
      setUploadingCover(false);
    }
  };

  const removeCapsule = async (capsuleId: string) => {
    const confirmed = window.confirm('Delete this capsule? This also removes all items inside it.');
    if (!confirmed) return;

    await api.deleteCapsule(capsuleId);
    await refreshCapsules();
    setToast('Capsule deleted.');
  };

  const formatLastUpdated = (value: string) => {
    const date = new Date(value);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <AppShell
      title="Capsules"
      headerActions={(
        <button
          className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400"
          onClick={() => setCreateOpen(true)}
          type="button"
        >
          + Create Capsule
        </button>
      )}
    >
      {toast ? (
        <div className="mb-4 rounded-xl border border-teal-500/40 bg-teal-500/10 px-4 py-3 text-sm text-teal-100">
          {toast}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="animate-pulse rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
              <div className="aspect-video rounded-xl bg-slate-800" />
              <div className="mt-3 h-5 rounded bg-slate-800" />
              <div className="mt-2 h-4 w-3/4 rounded bg-slate-800" />
            </div>
          ))}
        </div>
      ) : sortedCapsules.length === 0 ? (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h3 className="text-xl font-semibold">No capsules yet</h3>
          <p className="mt-2 text-sm text-slate-400">Create your first capsule to start saving videos and web resources.</p>
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sortedCapsules.map((capsule) => (
            <article
              key={capsule.id}
              className="group rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-[0_12px_30px_rgba(2,6,23,0.28)] transition duration-200 hover:scale-[1.02] hover:border-slate-700 hover:shadow-[0_20px_45px_rgba(2,6,23,0.45)]"
            >
              <Link href={`/capsules/${capsule.id}`} className="block">
                {capsule.coverImageUrl ? (
                  <img
                    alt={capsule.title}
                    className="aspect-video w-full rounded-xl border border-slate-800 object-cover"
                    src={capsule.coverImageUrl}
                  />
                ) : (
                  <CapsuleFallbackCover hasItems={capsule.itemCount > 0} />
                )}

                <h3 className="mt-3 line-clamp-1 text-lg font-semibold">{capsule.title}</h3>
                <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-400">{capsule.description || 'No description yet.'}</p>
              </Link>

              {capsule.tags.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {capsule.tags.slice(0, 4).map((tag) => (
                    <span key={tag} className="rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-xs text-teal-200">
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                <span>{capsule.itemCount} items</span>
                <span>Updated {formatLastUpdated(capsule.lastUpdatedAt)}</span>
              </div>

              <div className="mt-4 flex gap-2 opacity-100 transition duration-200 sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100">
                <button
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800"
                  onClick={() => void openEditModal(capsule)}
                  type="button"
                >
                  Edit
                </button>
                <button
                  className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs text-rose-200 transition hover:bg-rose-500/10"
                  onClick={() => void removeCapsule(capsule.id)}
                  type="button"
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      <CapsuleEditorModal
        loading={saving}
        mode="create"
        onClose={closeCreateModal}
        onSave={createCapsule}
        open={createOpen}
      />

      <CapsuleEditorModal
        coverCandidates={editCoverCandidates}
        coverUploadEnabled
        initialValue={editTarget}
        loading={saving}
        mode="edit"
        onClose={() => {
          setEditTarget(null);
          setEditCoverCandidates([]);
        }}
        onSave={updateCapsule}
        onUploadCover={uploadCapsuleCover}
        open={Boolean(editTarget)}
        uploadingCover={uploadingCover}
      />
    </AppShell>
  );
}
