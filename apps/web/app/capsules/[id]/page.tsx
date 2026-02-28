'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AddContentModal } from '../../../components/add-content-modal';
import { AppShell } from '../../../components/app-shell';
import { api } from '../../../lib/api';
import { CapsuleItem } from '../../../lib/types';

const guessMimeType = (fileName: string) => {
  const lowered = fileName.toLowerCase();
  if (lowered.endsWith('.pdf')) return 'application/pdf';
  if (lowered.endsWith('.doc')) return 'application/msword';
  if (lowered.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lowered.endsWith('.txt')) return 'text/plain';
  return 'application/octet-stream';
};

const toEmbedUrl = (sourceUrl?: string | null) => {
  if (!sourceUrl) return '';

  try {
    const parsed = new URL(sourceUrl);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace('/', '');
      return id ? `https://www.youtube.com/embed/${id}` : '';
    }

    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.pathname.startsWith('/embed/')) return sourceUrl;
      const id = parsed.searchParams.get('v');
      return id ? `https://www.youtube.com/embed/${id}` : '';
    }

    return '';
  } catch {
    return '';
  }
};

const toDomain = (url?: string | null) => {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export default function CapsulePage() {
  const params = useParams<{ id: string }>();
  const capsuleId = params.id;

  const [items, setItems] = useState<CapsuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string>('');
  const [addContentOpen, setAddContentOpen] = useState(false);
  const [addContentLoading, setAddContentLoading] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatAnswer, setChatAnswer] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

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
      setSaveMessage('Video added to capsule.');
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
      setSaveMessage('Web link added to capsule.');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Failed to add web link');
    } finally {
      setAddContentLoading(false);
    }
  };

  const addDocument = async (input: { title: string; description?: string; file: File }) => {
    if (!capsuleId) return;

    setAddContentLoading(true);
    try {
      setError(null);
      const contentType = input.file.type || guessMimeType(input.file.name);
      const upload = await api.createItemUploadUrl({
        capsuleId,
        fileName: input.file.name,
        contentType,
        fileSize: input.file.size,
      });

      const uploadResponse = await fetch(upload.uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
        },
        body: input.file,
      });

      if (!uploadResponse.ok) {
        throw new Error(`Failed to upload document: ${uploadResponse.status}`);
      }

      await api.createItem({
        capsuleId,
        type: 'document',
        title: input.title,
        description: input.description,
        sourceUrl: upload.fileUrl,
        filePath: upload.filePath,
        fileName: input.file.name,
        fileMimeType: contentType,
        fileSize: input.file.size,
      });

      await refresh();
      setAddContentOpen(false);
      setSaveMessage('Document uploaded.');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Failed to upload document');
    } finally {
      setAddContentLoading(false);
    }
  };

  const openDocument = async (item: CapsuleItem) => {
    try {
      const { downloadUrl } = await api.getItemDownloadUrl(item.id);
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Failed to open document');
    }
  };

  const askChat = async () => {
    if (!chatInput.trim() || !capsuleId) return;

    setChatLoading(true);
    try {
      setError(null);
      const response = await api.chat(capsuleId, chatInput);
      setChatAnswer(response.answer);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Failed to fetch chat response');
    } finally {
      setChatLoading(false);
    }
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
              {items.map((item) => (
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

                  {item.type === 'youtube' ? (
                    <>
                      {toEmbedUrl(item.sourceUrl) ? (
                        <iframe
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="aspect-video w-full rounded-xl border border-slate-800"
                          referrerPolicy="strict-origin-when-cross-origin"
                          src={toEmbedUrl(item.sourceUrl)}
                          title={item.title}
                        />
                      ) : (
                        <div className="aspect-video rounded-xl border border-slate-800 bg-slate-950/60" />
                      )}
                      <h3 className="mt-3 line-clamp-2 text-sm font-semibold">{item.title}</h3>
                      {item.description ? <p className="mt-1 line-clamp-2 text-xs text-slate-400">{item.description}</p> : null}
                    </>
                  ) : null}

                  {item.type === 'article' ? (
                    <div className="space-y-2">
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-slate-500">{toDomain(item.sourceUrl)}</p>
                        <h3 className="mt-1 line-clamp-2 text-sm font-semibold">{item.title}</h3>
                        <p className="mt-2 line-clamp-3 text-xs text-slate-400">{item.description || 'No summary provided.'}</p>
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
                    <div className="space-y-3">
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-slate-500">Document</p>
                        <h3 className="mt-1 line-clamp-2 text-sm font-semibold">{item.fileName || item.title}</h3>
                        <p className="mt-2 line-clamp-2 text-xs text-slate-400">{item.description || 'Uploaded study document.'}</p>
                        <p className="mt-2 text-xs text-slate-500">
                          {item.fileMimeType || 'Unknown type'}
                          {item.fileSize ? ` - ${Math.ceil(item.fileSize / 1024)} KB` : ''}
                        </p>
                      </div>
                      <button
                        className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-teal-400"
                        onClick={() => void openDocument(item)}
                        type="button"
                      >
                        {item.fileMimeType?.includes('pdf') ? 'Preview / Download' : 'Open / Download'}
                      </button>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </div>

        <aside className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 md:p-5">
          <h3 className="text-lg font-semibold">AI Study Chat</h3>
          <p className="mt-1 text-sm text-slate-400">Ask questions based on the content saved in this capsule.</p>
          <textarea
            className="mt-3 h-32 w-full rounded-xl border border-slate-700 bg-slate-950/60 p-3 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setChatInput(event.target.value)}
            placeholder="Ask your capsule..."
            value={chatInput}
          />
          <button
            className="mt-3 rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
            disabled={chatLoading}
            onClick={() => void askChat()}
            type="button"
          >
            {chatLoading ? 'Thinking...' : 'Ask'}
          </button>
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-sm text-slate-200">
            {chatAnswer || 'Answer will appear here.'}
          </div>
        </aside>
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
