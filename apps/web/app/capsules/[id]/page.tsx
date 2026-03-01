'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AddContentModal } from '../../../components/add-content-modal';
import { AppShell } from '../../../components/app-shell';
import { api } from '../../../lib/api';
import { CapsuleItem } from '../../../lib/types';

const guessMimeType = (fileName: string) => {
  const lowered = fileName.toLowerCase();
  if (lowered.endsWith('.pdf')) return 'application/pdf';
  if (lowered.endsWith('.txt')) return 'text/plain';
  if (lowered.endsWith('.md') || lowered.endsWith('.markdown')) return 'text/markdown';
  if (lowered.endsWith('.csv')) return 'text/csv';
  return 'application/octet-stream';
};

const supportedDocumentTypes = new Set<string>([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
]);

const mimeAliasMap: Record<string, string> = {
  'text/x-markdown': 'text/markdown',
  'text/x-csv': 'text/csv',
  'application/csv': 'text/csv',
  'application/vnd.ms-excel': 'text/csv',
};

const resolveDocumentMimeType = (file: File) => {
  const raw = file.type.toLowerCase().trim();
  const canonicalRaw = mimeAliasMap[raw] ?? raw;
  if (supportedDocumentTypes.has(canonicalRaw)) {
    return canonicalRaw;
  }

  const guessed = guessMimeType(file.name);
  const canonicalGuessed = mimeAliasMap[guessed] ?? guessed;
  if (supportedDocumentTypes.has(canonicalGuessed)) {
    return canonicalGuessed;
  }

  return '';
};

const getRelativeFilePath = (file: File) => {
  const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  return relative?.trim() || file.name;
};

const resolveYoutubeVideoId = (item: CapsuleItem) => {
  if (item.videoId?.trim()) return item.videoId.trim();
  if (!item.sourceUrl) return '';

  try {
    const parsed = new URL(item.sourceUrl);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.split('/').filter(Boolean)[0]?.trim() ?? '';
    }
    if (parsed.hostname.includes('youtube.com')) {
      const queryId = parsed.searchParams.get('v')?.trim();
      if (queryId) return queryId;
      if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
        return parsed.pathname.split('/').filter(Boolean)[1]?.trim() ?? '';
      }
    }
  } catch {
    return '';
  }

  return '';
};

const toDomain = (url?: string | null) => {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

type ItemStatus = NonNullable<CapsuleItem['processingStatus']>;

const statusLabelMap: Record<ItemStatus, string> = {
  pending: 'Queued',
  processing: 'Processing',
  ready: 'Ready',
  failed_invalid_video: 'Invalid Video',
  failed_no_transcript: 'No Transcript',
  failed_transcript_too_short: 'Transcript Too Short',
  failed_embedding: 'Embeddings Failed',
  failed_processing: 'Processing Failed',
};

const statusClassMap: Record<ItemStatus, string> = {
  pending: 'border-slate-700 text-slate-300',
  processing: 'border-amber-500/30 text-amber-200',
  ready: 'border-emerald-500/30 text-emerald-200',
  failed_invalid_video: 'border-rose-500/30 text-rose-200',
  failed_no_transcript: 'border-rose-500/30 text-rose-200',
  failed_transcript_too_short: 'border-rose-500/30 text-rose-200',
  failed_embedding: 'border-rose-500/30 text-rose-200',
  failed_processing: 'border-rose-500/30 text-rose-200',
};

const resolveItemStatus = (item: CapsuleItem): ItemStatus => {
  const next = item.processingStatus;
  if (next && next in statusLabelMap) {
    return next as ItemStatus;
  }
  return 'pending';
};

const getYoutubeThumbnail = (item: CapsuleItem) => {
  if (item.thumbnailUrl?.trim()) return item.thumbnailUrl.trim();
  const videoId = resolveYoutubeVideoId(item);
  if (!videoId) return '';
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
};

export default function CapsulePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const capsuleId = params.id;

  const [items, setItems] = useState<CapsuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string>('');
  const [addContentOpen, setAddContentOpen] = useState(false);
  const [addContentLoading, setAddContentLoading] = useState(false);

  const refresh = async () => {
    if (!capsuleId) return;

    setError(null);
    const data = await api.listItems(capsuleId);
    setItems(data);
  };

  useEffect(() => {
    if (!capsuleId) return;

    setLoading(true);
    void refresh()
      .catch((nextError) => {
        setError(nextError instanceof Error ? nextError.message : 'Failed to load items');
      })
      .finally(() => setLoading(false));
  }, [capsuleId]);

  useEffect(() => {
    if (!saveMessage) return;
    const timer = setTimeout(() => setSaveMessage(''), 2800);
    return () => clearTimeout(timer);
  }, [saveMessage]);

  const removeItem = async (itemId: string) => {
    const confirmed = window.confirm('Remove this item from capsule?');
    if (!confirmed) return;

    try {
      await api.deleteItem(itemId);
      await refresh();
      setSaveMessage('Item removed.');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Failed to remove item');
    }
  };

  const addYouTube = async (input: { sourceUrl: string; title: string; description?: string }) => {
    if (!capsuleId) return;
    setAddContentLoading(true);
    try {
      setError(null);
      await api.createItem({
        capsuleId,
        type: 'youtube',
        sourceUrl: input.sourceUrl,
        title: input.title,
        description: input.description,
      });
      await refresh();
      setAddContentOpen(false);
      setSaveMessage('Video added. Processing started in background.');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Failed to add video');
    } finally {
      setAddContentLoading(false);
    }
  };

  const addWeb = async (input: { sourceUrl: string; title: string; description?: string }) => {
    if (!capsuleId) return;
    setAddContentLoading(true);
    try {
      setError(null);
      await api.createItem({
        capsuleId,
        type: 'article',
        sourceUrl: input.sourceUrl,
        title: input.title,
        description: input.description,
      });
      await refresh();
      setAddContentOpen(false);
      setSaveMessage('Web link added. Processing started in background.');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Failed to add web link');
    } finally {
      setAddContentLoading(false);
    }
  };

  const addDocument = async (input: { files: File[]; description?: string }) => {
    if (!capsuleId) return;

    setAddContentLoading(true);
    try {
      setError(null);
      let uploaded = 0;
      let skipped = 0;
      const failed: string[] = [];
      const uploadedNames: string[] = [];

      for (const file of input.files) {
        const displayPath = getRelativeFilePath(file);
        const contentType = resolveDocumentMimeType(file);
        if (!contentType) {
          skipped += 1;
          continue;
        }

        try {
          const upload = await api.createItemUploadUrl({
            capsuleId,
            fileName: file.name,
            contentType,
            fileSize: file.size,
          });

          const uploadResponse = await fetch(upload.uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': contentType,
            },
            body: file,
          });

          if (!uploadResponse.ok) {
            throw new Error(`Upload failed (${uploadResponse.status})`);
          }

          await api.createItem({
            capsuleId,
            type: 'document',
            title: displayPath,
            description: input.description,
            sourceUrl: upload.fileUrl,
            filePath: upload.filePath,
            fileName: file.name,
            fileMimeType: contentType,
            fileSize: file.size,
          });

          uploaded += 1;
          uploadedNames.push(displayPath);
        } catch (fileError) {
          const message = fileError instanceof Error ? fileError.message : 'Unknown error';
          failed.push(`${displayPath}: ${message}`);
        }
      }

      await refresh();
      setAddContentOpen(false);
      if (failed.length > 0) {
        setError(`Some files failed: ${failed.slice(0, 3).join(' | ')}${failed.length > 3 ? ' | ...' : ''}`);
      }
      const preview = uploadedNames.slice(0, 3).join(', ');
      setSaveMessage(
        `Queued ${uploaded} file(s) for processing.${preview ? ` ${preview}${uploadedNames.length > 3 ? ', ...' : ''}.` : ''}${skipped > 0 ? ` Skipped ${skipped} unsupported file(s).` : ''}`,
      );
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Failed to upload document');
    } finally {
      setAddContentLoading(false);
    }
  };

  const openStudyView = (itemId: string) => {
    if (!capsuleId) return;
    router.push(`/capsules/${capsuleId}/study?item=${encodeURIComponent(itemId)}` as never);
  };

  return (
    <AppShell
      title="Capsule Workspace"
      headerActions={(
        <button
          className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400"
          onClick={() => setAddContentOpen(true)}
          type="button"
        >
          + Add Content
        </button>
      )}
    >
      <section className="space-y-6">
        <div>
          <Link
            className="inline-flex rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition hover:bg-slate-800"
            href="/dashboard"
          >
            Back to My Capsules
          </Link>
        </div>

        {saveMessage ? (
          <p className="rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-sm text-teal-100">{saveMessage}</p>
        ) : null}
        {error ? (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>
        ) : null}

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-teal-400">Study Workspace</p>
              <h2 className="mt-1 text-xl font-semibold">Content Library</h2>
            </div>
            <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">
              {items.length} items
            </span>
          </div>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="animate-pulse rounded-2xl border border-slate-800 bg-slate-900 p-3">
                  <div className="aspect-video rounded-xl bg-slate-800" />
                  <div className="mt-3 h-4 rounded bg-slate-800" />
                  <div className="mt-2 h-3 w-2/3 rounded bg-slate-800" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-sm text-slate-400">
              No content yet. Use <span className="font-semibold text-slate-200">+ Add Content</span> to start your study set.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => {
                const itemStatus = resolveItemStatus(item);
                const itemStatusClass = statusClassMap[itemStatus];

                return (
                  <article
                    key={item.id}
                    className="group relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 p-3 transition duration-200 hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-[0_12px_25px_rgba(2,6,23,0.35)]"
                  >
                    <button
                      className="absolute right-2 top-2 rounded-lg border border-rose-500/40 bg-slate-950/70 px-2 py-1 text-xs text-rose-200 opacity-100 transition hover:bg-rose-500/10 sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100"
                      onClick={() => void removeItem(item.id)}
                      type="button"
                    >
                      Remove
                    </button>

                    <div className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] ${itemStatusClass}`}>
                      {statusLabelMap[itemStatus]}
                    </div>

                    {item.type === 'youtube' ? (
                      <div className="mt-2 space-y-2">
                        {getYoutubeThumbnail(item) ? (
                          <img
                            alt={item.title}
                            className="aspect-video w-full rounded-xl border border-slate-800 object-cover"
                            src={getYoutubeThumbnail(item)}
                          />
                        ) : (
                          <div className="aspect-video rounded-xl border border-slate-800 bg-slate-950/60" />
                        )}

                        <h3 className="line-clamp-2 text-sm font-semibold">{item.title}</h3>
                        <p className="line-clamp-2 text-xs text-slate-400">
                          {item.summaryText || item.description || 'Transcript, summary, and embeddings are processed in background.'}
                        </p>

                        <button
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800"
                          onClick={() => openStudyView(item.id)}
                          type="button"
                        >
                          Open Study View
                        </button>
                      </div>
                    ) : null}

                    {item.type === 'article' ? (
                      <div className="mt-2 space-y-2">
                        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                          <p className="text-xs uppercase tracking-wide text-slate-500">{toDomain(item.sourceUrl)}</p>
                          <h3 className="mt-1 line-clamp-2 text-sm font-semibold">{item.title}</h3>
                          <p className="mt-2 line-clamp-3 text-xs text-slate-400">{item.summaryText || item.description || 'Processing in background.'}</p>
                        </div>
                        {item.sourceUrl ? (
                          <a
                            className="inline-flex rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800"
                            href={item.sourceUrl}
                            rel="noreferrer"
                            target="_blank"
                          >
                            Open Link
                          </a>
                        ) : null}
                      </div>
                    ) : null}

                    {item.type === 'document' ? (
                      <div className="mt-2 space-y-3">
                        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                          <p className="text-xs uppercase tracking-wide text-slate-500">Document</p>
                          <h3 className="mt-1 break-all text-sm font-semibold">{item.title || item.fileName}</h3>
                          {item.fileName && item.title !== item.fileName ? (
                            <p className="mt-1 text-[11px] text-slate-500">File: {item.fileName}</p>
                          ) : null}
                          <p className="mt-2 line-clamp-2 text-xs text-slate-400">{item.summaryText || item.description || 'Processing in background.'}</p>
                          <p className="mt-2 text-xs text-slate-500">
                            {item.fileMimeType || 'Unknown type'}
                            {item.fileSize ? ` - ${Math.ceil(item.fileSize / 1024)} KB` : ''}
                          </p>
                        </div>
                        <button
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800"
                          onClick={() => openStudyView(item.id)}
                          type="button"
                        >
                          Open Study View
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <AddContentModal
        loading={addContentLoading}
        onAddDocument={addDocument}
        onAddWeb={addWeb}
        onAddYoutube={addYouTube}
        onClose={() => {
          if (addContentLoading) return;
          setAddContentOpen(false);
        }}
        open={addContentOpen}
      />
    </AppShell>
  );
}
