'use client';

import { useEffect, useMemo, useState } from 'react';
import { CreateCapsuleInput, CapsuleSummary } from '../lib/types';
import { Modal } from './modal';

type CoverCandidate = {
  url: string;
  label?: string;
};

type CoverTab = 'upload' | 'url' | 'thumbnails';

type CapsuleEditorModalProps = {
  open: boolean;
  mode: 'create' | 'edit';
  initialValue?: CapsuleSummary | null;
  loading: boolean;
  uploadingCover?: boolean;
  coverCandidates?: CoverCandidate[];
  coverUploadEnabled?: boolean;
  onUploadCover?: (file: File) => Promise<string>;
  onClose: () => void;
  onSave: (input: CreateCapsuleInput) => Promise<void>;
};

export function CapsuleEditorModal({
  open,
  mode,
  initialValue,
  loading,
  uploadingCover = false,
  coverCandidates = [],
  coverUploadEnabled = false,
  onUploadCover,
  onClose,
  onSave,
}: CapsuleEditorModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [coverPanelOpen, setCoverPanelOpen] = useState(false);
  const [coverTab, setCoverTab] = useState<CoverTab>('url');
  const [error, setError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  const availableCoverTabs = useMemo<Array<{ id: CoverTab; label: string }>>(() => {
    const tabs: Array<{ id: CoverTab; label: string }> = [];
    if (coverUploadEnabled && onUploadCover) tabs.push({ id: 'upload', label: 'Upload' });
    tabs.push({ id: 'url', label: 'Image URL' });
    if (coverCandidates.length > 0) tabs.push({ id: 'thumbnails', label: 'From Saved Thumbnails' });
    return tabs;
  }, [coverCandidates.length, coverUploadEnabled, onUploadCover]);

  useEffect(() => {
    if (!open) return;
    setTitle(initialValue?.title ?? '');
    setDescription(initialValue?.description ?? '');
    setCoverImageUrl(initialValue?.coverImageUrl ?? '');
    setTagsInput(initialValue?.tags?.join(', ') ?? '');
    setCoverPanelOpen(false);
    setCoverTab(coverUploadEnabled ? 'upload' : 'url');
    setError(null);
    setCoverError(null);
  }, [open, initialValue, coverUploadEnabled]);

  useEffect(() => {
    if (availableCoverTabs.some((tab) => tab.id === coverTab)) return;
    const first = availableCoverTabs[0];
    if (first) {
      setCoverTab(first.id);
    }
  }, [availableCoverTabs, coverTab]);

  const tagsPreview = useMemo(() => {
    const seen = new Set<string>();
    const tags: string[] = [];
    for (const chunk of tagsInput.split(',')) {
      const tag = chunk.trim().toLowerCase();
      if (!tag || seen.has(tag)) continue;
      seen.add(tag);
      tags.push(tag);
      if (tags.length >= 8) break;
    }
    return tags;
  }, [tagsInput]);

  const submit = async () => {
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }

    setError(null);
    await onSave({
      title: title.trim(),
      description: description.trim(),
      coverImageUrl: coverImageUrl.trim(),
      tags: tagsPreview,
    });
  };

  const handleUploadCover = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCoverError('Please choose an image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCoverError('Cover image must be 10MB or smaller.');
      return;
    }
    if (!onUploadCover) {
      setCoverError('Cover upload is unavailable.');
      return;
    }

    setCoverError(null);

    try {
      const url = await onUploadCover(file);
      setCoverImageUrl(url);
    } catch (uploadError) {
      setCoverError(uploadError instanceof Error ? uploadError.message : 'Failed to upload cover image.');
    }
  };

  const trimmedCoverImageUrl = coverImageUrl.trim();
  const fallbackCoverImageUrl = !trimmedCoverImageUrl ? coverCandidates[0]?.url?.trim() ?? '' : '';
  const previewCoverImageUrl = trimmedCoverImageUrl || fallbackCoverImageUrl;
  const usingVideoThumbnailFallback = !trimmedCoverImageUrl && Boolean(fallbackCoverImageUrl);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Create Capsule' : 'Edit Capsule'}
      footer={(
        <>
          <button
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-200 transition hover:bg-slate-800"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
            disabled={loading || uploadingCover}
            onClick={() => void submit()}
            type="button"
          >
            {loading ? 'Saving...' : mode === 'create' ? 'Create Capsule' : 'Save Changes'}
          </button>
        </>
      )}
    >
      <div className="space-y-2">
        <label className="block text-sm text-slate-300" htmlFor="capsule-title">Title</label>
        <input
          id="capsule-title"
          className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. AI Product Breakdowns"
          value={title}
        />
      </div>

      <div className="space-y-2">
        <label className="block text-sm text-slate-300" htmlFor="capsule-description">Description</label>
        <textarea
          id="capsule-description"
          className="min-h-20 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
          onChange={(event) => setDescription(event.target.value)}
          placeholder="What should this capsule collect?"
          value={description}
        />
      </div>

      <div className="space-y-2">
        <label className="block text-sm text-slate-300" htmlFor="capsule-tags">Tags (comma separated)</label>
        <input
          id="capsule-tags"
          className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
          onChange={(event) => setTagsInput(event.target.value)}
          placeholder="ai, product, tutorials"
          value={tagsInput}
        />
        {tagsPreview.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {tagsPreview.map((tag) => (
              <span key={tag} className="rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs text-teal-200">
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/30 p-3">
          <div className="flex items-center gap-3">
            {previewCoverImageUrl ? (
              <img
                alt="Cover preview"
                className="h-16 w-28 shrink-0 rounded-lg border border-slate-700 object-cover"
                src={previewCoverImageUrl}
              />
            ) : (
              <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-900/70 text-[11px] text-slate-500">
                No cover
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="text-sm text-slate-200">Cover Image</p>
              {usingVideoThumbnailFallback ? (
                <p className="text-xs text-teal-300/90">Using video thumbnail</p>
              ) : trimmedCoverImageUrl ? (
                <p className="text-xs text-slate-400">Custom cover selected</p>
              ) : (
                <p className="text-xs text-slate-500">Optional enhancement</p>
              )}
            </div>

            <button
              className="shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800"
              onClick={() => {
                setCoverError(null);
                setCoverPanelOpen((current) => !current);
              }}
              type="button"
            >
              {coverPanelOpen ? 'Close' : 'Change Cover Image'}
            </button>
          </div>

          {coverPanelOpen ? (
            <div className="mt-3 space-y-3 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
              <div className="flex gap-1 overflow-x-auto pb-1">
                {availableCoverTabs.map((tab) => (
                  <button
                    key={tab.id}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs transition ${
                      coverTab === tab.id
                        ? 'bg-teal-500 text-slate-950'
                        : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                    onClick={() => setCoverTab(tab.id)}
                    type="button"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {coverTab === 'upload' && coverUploadEnabled && onUploadCover ? (
                <div className="space-y-2">
                  <input
                    id="capsule-cover-upload"
                    accept="image/*"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-slate-200"
                    disabled={uploadingCover}
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      void handleUploadCover(file);
                    }}
                    type="file"
                  />
                  {uploadingCover ? <p className="text-xs text-slate-400">Uploading cover...</p> : null}
                </div>
              ) : null}

              {coverTab === 'url' ? (
                <div className="space-y-2">
                  <input
                    id="capsule-cover-url"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
                    onChange={(event) => {
                      setCoverError(null);
                      setCoverImageUrl(event.target.value);
                    }}
                    placeholder="https://..."
                    value={coverImageUrl}
                  />
                </div>
              ) : null}

              {coverTab === 'thumbnails' ? (
                <div className="max-h-56 overflow-y-auto pr-1">
                  {coverCandidates.length === 0 ? (
                    <p className="text-xs text-slate-500">No saved video thumbnails yet.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {coverCandidates.map((candidate) => {
                        const selected = trimmedCoverImageUrl === candidate.url;
                        return (
                          <button
                            key={candidate.url}
                            className={`overflow-hidden rounded-lg border transition ${
                              selected ? 'border-teal-500 ring-1 ring-teal-400/40' : 'border-slate-700 hover:border-slate-500'
                            }`}
                            onClick={() => {
                              setCoverError(null);
                              setCoverImageUrl(candidate.url);
                            }}
                            type="button"
                          >
                            <img
                              alt={candidate.label ?? 'YouTube thumbnail option'}
                              className="aspect-video w-full object-cover"
                              src={candidate.url}
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null}

              {trimmedCoverImageUrl ? (
                <button
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800"
                  onClick={() => setCoverImageUrl('')}
                  type="button"
                >
                  Remove custom cover
                </button>
              ) : null}

              {coverError ? <p className="text-sm text-rose-300">{coverError}</p> : null}
            </div>
          ) : null}
        </div>
      </div>

      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
    </Modal>
  );
}
