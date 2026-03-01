'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AppShell } from '../../../../components/app-shell';
import { YoutubePlayer } from '../../../../components/youtube-player';
import { api } from '../../../../lib/api';
import { CapsuleItem } from '../../../../lib/types';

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

const parseJsonArray = (value: string) => {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [] as string[];
    return parsed.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
  } catch {
    return [] as string[];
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

type PlayableVideo = {
  item: CapsuleItem;
  videoId: string;
};

type AskScope = 'item' | 'capsule';

const isMarkdownDocument = (item: CapsuleItem) => {
  if (item.type !== 'document') return false;
  const mime = item.fileMimeType?.toLowerCase().trim() ?? '';
  const name = (item.fileName || item.title || '').toLowerCase();
  return mime.includes('markdown') || mime === 'text/x-markdown' || name.endsWith('.md') || name.endsWith('.markdown');
};

const isTextDocument = (item: CapsuleItem) => {
  if (item.type !== 'document') return false;
  const mime = item.fileMimeType?.toLowerCase().trim() ?? '';
  const name = (item.fileName || item.title || '').toLowerCase();
  return (
    mime === 'text/plain'
    || mime === 'text/markdown'
    || mime === 'text/x-markdown'
    || mime === 'text/csv'
    || mime === 'text/x-csv'
    || mime === 'application/csv'
    || mime === 'application/vnd.ms-excel'
    || name.endsWith('.txt')
    || name.endsWith('.md')
    || name.endsWith('.markdown')
    || name.endsWith('.csv')
  );
};

export default function CapsuleStudyPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const capsuleId = params.id;
  const selectedItemId = searchParams.get('item')?.trim() ?? '';

  const [items, setItems] = useState<CapsuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [itemAskInput, setItemAskInput] = useState('');
  const [itemAskAnswer, setItemAskAnswer] = useState('');
  const [itemAskLoading, setItemAskLoading] = useState(false);
  const [itemAskError, setItemAskError] = useState<string | null>(null);
  const [askScope, setAskScope] = useState<AskScope>('item');
  const [documentRawContent, setDocumentRawContent] = useState<string | null>(null);
  const [documentRawLoading, setDocumentRawLoading] = useState(false);
  const [documentRawError, setDocumentRawError] = useState<string | null>(null);
  const [documentRawLoaded, setDocumentRawLoaded] = useState(false);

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

  const selectedItem = useMemo(() => {
    if (!selectedItemId) return null;
    return items.find((item) => item.id === selectedItemId) ?? null;
  }, [items, selectedItemId]);

  const playableVideos = useMemo<PlayableVideo[]>(() => {
    const next: PlayableVideo[] = [];

    items.forEach((item) => {
      if (item.type !== 'youtube') return;
      const videoId = resolveYoutubeVideoId(item);
      if (!videoId) return;
      next.push({ item, videoId });
    });

    return next;
  }, [items]);

  const activeVideoIndex = useMemo(() => {
    return playableVideos.findIndex((entry) => entry.item.id === selectedItemId);
  }, [playableVideos, selectedItemId]);

  const activeVideo = activeVideoIndex >= 0 ? playableVideos[activeVideoIndex] : null;
  const previousVideo = activeVideoIndex > 0 ? playableVideos[activeVideoIndex - 1] : null;
  const nextVideo = activeVideoIndex >= 0 && activeVideoIndex < playableVideos.length - 1 ? playableVideos[activeVideoIndex + 1] : null;

  const activeItem = selectedItem ?? items[0] ?? null;

  useEffect(() => {
    if (!capsuleId || loading || items.length === 0) return;

    const hasValidSelection = selectedItemId
      ? items.some((item) => item.id === selectedItemId)
      : false;

    if (hasValidSelection) return;
    const fallbackItem = items[0];
    if (!fallbackItem) return;

    router.replace(`/capsules/${capsuleId}/study?item=${encodeURIComponent(fallbackItem.id)}` as never);
  }, [capsuleId, loading, items, router, selectedItemId]);

  useEffect(() => {
    setItemAskInput('');
    setItemAskAnswer('');
    setItemAskError(null);
    setAskScope('item');
  }, [activeItem?.id]);

  useEffect(() => {
    setDocumentRawContent(null);
    setDocumentRawLoading(false);
    setDocumentRawError(null);
    setDocumentRawLoaded(false);

    if (!activeItem || activeItem.type !== 'document' || !isTextDocument(activeItem)) {
      return;
    }

    let cancelled = false;

    const loadRawDocument = async () => {
      try {
        setDocumentRawLoading(true);
        const { downloadUrl } = await api.getItemDownloadUrl(activeItem.id);
        const response = await fetch(downloadUrl);
        if (!response.ok) {
          throw new Error(`Failed to load document content (${response.status})`);
        }
        const rawText = await response.text();
        if (!cancelled) {
          setDocumentRawContent(rawText);
          setDocumentRawError(null);
          setDocumentRawLoaded(true);
        }
      } catch (nextError) {
        if (!cancelled) {
          setDocumentRawContent(null);
          setDocumentRawError(nextError instanceof Error ? nextError.message : 'Failed to load original file content');
          setDocumentRawLoaded(false);
        }
      } finally {
        if (!cancelled) {
          setDocumentRawLoading(false);
        }
      }
    };

    void loadRawDocument();

    return () => {
      cancelled = true;
    };
  }, [activeItem]);

  const openStudyItem = (itemId: string) => {
    if (!capsuleId) return;
    router.push(`/capsules/${capsuleId}/study?item=${encodeURIComponent(itemId)}` as never);
  };

  const askItem = async () => {
    if (!activeItem || !itemAskInput.trim()) return;

    setItemAskLoading(true);
    setItemAskError(null);

    try {
      const question = itemAskInput.trim();
      let response: { answer: string; citations: Array<{ id: string; score: number }> };

      if (askScope === 'item') {
        const status = resolveItemStatus(activeItem);
        if (status !== 'ready') return;
        response = await api.chatItem(activeItem.id, question);
      } else {
        if (!capsuleId) return;
        response = await api.chat(capsuleId, question);
      }

      setItemAskAnswer(response.answer);
    } catch (nextError) {
      setItemAskError(nextError instanceof Error ? nextError.message : 'Failed to ask');
    } finally {
      setItemAskLoading(false);
    }
  };

  const handleVideoEnded = () => {
    if (!nextVideo) return;
    openStudyItem(nextVideo.item.id);
  };

  const activeHighlights = activeItem ? parseJsonArray(activeItem.highlightsJson ?? '[]') : [];
  const activeKeywords = activeItem ? parseJsonArray(activeItem.keywordsJson ?? '[]') : [];
  const activeItemStatus = activeItem ? resolveItemStatus(activeItem) : 'pending';
  const hasReadyCapsuleItems = items.some((item) => resolveItemStatus(item) === 'ready');
  const askDisabled = itemAskLoading
    || (askScope === 'item' && activeItemStatus !== 'ready')
    || (askScope === 'capsule' && !hasReadyCapsuleItems);
  const activeContent = (() => {
    if (!activeItem) return '';
    const textDocument = activeItem.type === 'document' && isTextDocument(activeItem);
    if (textDocument) {
      return documentRawLoaded ? (documentRawContent ?? '') : '';
    }
    return activeItem.transcriptText?.trim()
      || activeItem.summaryText?.trim()
      || activeItem.description
      || '';
  })();
  const activeDocumentIsText = activeItem ? activeItem.type === 'document' && isTextDocument(activeItem) : false;
  const markdownMode = activeItem ? isMarkdownDocument(activeItem) : false;
  const contentGridClass = activeVideo
    ? 'grid h-[calc(100%-0.75rem)] grid-cols-1 xl:grid-cols-[minmax(0,1.75fr)_minmax(280px,340px)]'
    : 'grid h-[calc(100%-0.75rem)] grid-cols-1 xl:grid-cols-[minmax(0,2.25fr)_minmax(280px,340px)]';

  return (
    <AppShell mainClassName="px-0 py-0" title="Study View">
      {error ? (
        <p className="mx-4 mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200 md:mx-8">{error}</p>
      ) : null}

      {loading ? (
        <section className="h-[calc(100dvh-4.5rem)] animate-pulse pb-3">
          <div className="grid h-[calc(100%-0.75rem)] grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
            <div className="border-b border-slate-800/80 p-4 xl:border-b-0 xl:border-r xl:p-6">
              <div className="h-10 w-44 rounded-xl bg-slate-800" />
              <div className="mt-6 h-[70vh] rounded-2xl bg-slate-900" />
            </div>
            <div className="p-4 xl:p-6">
              <div className="h-5 w-20 rounded bg-slate-800" />
              <div className="mt-3 h-24 rounded-xl bg-slate-900" />
            </div>
          </div>
        </section>
      ) : items.length === 0 ? (
        <section className="mx-4 mt-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 md:mx-8">
          <p className="text-sm text-slate-300">No study resources are available in this capsule yet.</p>
          <Link
            className="mt-4 inline-flex rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition hover:bg-slate-800"
            href={`/capsules/${capsuleId}`}
          >
            Back to Workspace
          </Link>
        </section>
      ) : activeItem ? (
        <section className="h-[calc(100dvh-4.5rem)] overflow-hidden pb-3">
          <div className={contentGridClass}>
            <div className="flex min-h-0 flex-col border-b border-slate-800/80 p-3 xl:border-b-0 xl:border-r xl:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  className="inline-flex rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition hover:bg-slate-800"
                  href={`/capsules/${capsuleId}`}
                >
                  Back to Workspace
                </Link>

                <div className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] ${statusClassMap[resolveItemStatus(activeItem)]}`}>
                  {statusLabelMap[resolveItemStatus(activeItem)]}
                </div>
              </div>

              <h3 className="mt-1 line-clamp-1 text-lg font-semibold md:text-xl">{activeItem.title}</h3>
              <p className="line-clamp-2 text-xs text-slate-400">
                {activeItem.description || 'Study with summary, highlights, keywords, and resource-level Ask.'}
              </p>

              {activeVideo ? (
                <>
                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!previousVideo}
                      onClick={() => previousVideo && openStudyItem(previousVideo.item.id)}
                      type="button"
                    >
                      Previous Video
                    </button>
                    <button
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!nextVideo}
                      onClick={() => nextVideo && openStudyItem(nextVideo.item.id)}
                      type="button"
                    >
                      Next Video
                    </button>
                  </div>

                  <div className="mt-1.5 min-h-[440px] flex-1 md:min-h-[560px] xl:min-h-0">
                    <div className="flex h-full min-h-0 flex-col">
                      <div className="min-h-0 flex-1 pb-3">
                        <div className="h-full w-full">
                          <YoutubePlayer
                            autoplay
                            key={activeItem.id}
                            layout="fill"
                            onEnded={handleVideoEnded}
                            videoId={activeVideo.videoId}
                          />
                        </div>
                      </div>
                      {!activeItem.processingError ? <div aria-hidden className="h-3" /> : null}
                    </div>

                    {activeItem.processingError ? (
                      <p className="mt-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                        {activeItem.processingError}
                      </p>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {activeItem.type === 'article' && activeItem.sourceUrl ? (
                      <a
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-slate-800"
                        href={activeItem.sourceUrl}
                        rel="noreferrer"
                        target="_blank"
                      >
                        Open Source
                      </a>
                    ) : null}
                  </div>

                  <div className="mt-2 min-h-[440px] flex-1 md:min-h-[560px] xl:min-h-0">
                    <div className="h-full overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                      {documentRawLoading ? (
                        <p className="text-sm text-slate-400">Loading original file content...</p>
                      ) : null}
                      {!documentRawLoading && documentRawError && activeDocumentIsText ? (
                        <p className="text-sm text-rose-300">
                          Failed to load original file content for viewer: {documentRawError}
                        </p>
                      ) : null}
                      {activeContent ? (
                        markdownMode ? (
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              h1: ({ children }) => <h1 className="mt-2 text-2xl font-semibold text-slate-100">{children}</h1>,
                              h2: ({ children }) => <h2 className="mt-2 text-xl font-semibold text-slate-100">{children}</h2>,
                              h3: ({ children }) => <h3 className="mt-2 text-lg font-semibold text-slate-200">{children}</h3>,
                              p: ({ children }) => <p className="my-2 whitespace-pre-wrap text-sm leading-6 text-slate-200">{children}</p>,
                              ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-5 text-sm text-slate-200">{children}</ul>,
                              ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-5 text-sm text-slate-200">{children}</ol>,
                              li: ({ children }) => <li>{children}</li>,
                              blockquote: ({ children }) => <blockquote className="my-2 border-l-2 border-slate-600 pl-3 text-sm text-slate-300">{children}</blockquote>,
                              code: ({ children, className }) => {
                                if (!className) {
                                  return <code className="rounded bg-slate-900 px-1 py-0.5 text-xs text-emerald-200">{children}</code>;
                                }
                                return <code className={className}>{children}</code>;
                              },
                              pre: ({ children }) => <pre className="my-3 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs text-slate-200">{children}</pre>,
                              table: ({ children }) => <table className="my-3 min-w-full border-collapse text-left text-xs text-slate-200">{children}</table>,
                              thead: ({ children }) => <thead className="bg-slate-900/80 text-slate-100">{children}</thead>,
                              tbody: ({ children }) => <tbody>{children}</tbody>,
                              tr: ({ children }) => <tr className="odd:bg-slate-950/60">{children}</tr>,
                              th: ({ children }) => <th className="border-b border-slate-700 px-3 py-2 font-semibold">{children}</th>,
                              td: ({ children }) => <td className="border-b border-slate-800 px-3 py-2 align-top">{children}</td>,
                              hr: () => <hr className="my-3 border-slate-700" />,
                            }}
                          >
                            {activeContent}
                          </ReactMarkdown>
                        ) : (
                          <pre className="whitespace-pre-wrap text-sm leading-6 text-slate-200">{activeContent}</pre>
                        )
                      ) : (
                        <p className="text-sm text-slate-400">
                          {activeDocumentIsText
                            ? (documentRawLoaded ? 'This file is empty.' : 'Original file content will appear here once loaded.')
                            : 'Extracted content will appear after processing completes.'}
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <aside className="min-h-0 overflow-y-auto bg-slate-950/50 p-3 xl:p-4">
              <div className="space-y-4">
                <section className="space-y-2">
                  <h4 className="text-sm font-semibold">Summary</h4>
                  <p className="text-xs text-slate-300">
                    {activeItem.summaryText || 'Summary will appear after processing completes.'}
                  </p>
                </section>

                <section className="space-y-2">
                  <h4 className="text-sm font-semibold">Highlights</h4>
                  {activeHighlights.length === 0 ? (
                    <p className="text-xs text-slate-400">Highlights will appear after processing.</p>
                  ) : (
                    <ul className="space-y-1 text-xs text-slate-300">
                      {activeHighlights.map((highlight) => (
                        <li key={highlight} className="rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1">
                          {highlight}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="space-y-2">
                  <h4 className="text-sm font-semibold">Keywords</h4>
                  {activeKeywords.length === 0 ? (
                    <p className="text-xs text-slate-400">Keywords will appear after processing.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {activeKeywords.map((keyword) => (
                        <span key={keyword} className="rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-xs text-teal-200">
                          {keyword}
                        </span>
                      ))}
                    </div>
                  )}
                </section>

                <section className="space-y-2">
                  <h4 className="text-sm font-semibold">Ask</h4>
                  <div className="flex gap-2">
                    <button
                      className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                        askScope === 'item'
                          ? 'border-teal-500/50 bg-teal-500/15 text-teal-200'
                          : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                      onClick={() => {
                        setAskScope('item');
                        setItemAskAnswer('');
                        setItemAskError(null);
                      }}
                      type="button"
                    >
                      This Resource
                    </button>
                    <button
                      className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                        askScope === 'capsule'
                          ? 'border-teal-500/50 bg-teal-500/15 text-teal-200'
                          : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                      onClick={() => {
                        setAskScope('capsule');
                        setItemAskAnswer('');
                        setItemAskError(null);
                      }}
                      type="button"
                    >
                      Entire Capsule
                    </button>
                  </div>
                  <textarea
                    className="h-24 w-full rounded-xl border border-slate-700 bg-slate-950/60 p-3 text-sm outline-none transition focus:border-teal-500"
                    onChange={(event) => setItemAskInput(event.target.value)}
                    placeholder={askScope === 'item' ? 'Ask about this resource only...' : 'Ask across all ready resources in this capsule...'}
                    value={itemAskInput}
                  />
                  <button
                    className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
                    disabled={askDisabled}
                    onClick={() => void askItem()}
                    type="button"
                  >
                    {itemAskLoading ? 'Thinking...' : 'Ask'}
                  </button>
                  {askScope === 'item' && activeItemStatus !== 'ready' ? (
                    <p className="text-xs text-slate-400">Ask is enabled only after transcript and embeddings are ready.</p>
                  ) : null}
                  {askScope === 'capsule' && !hasReadyCapsuleItems ? (
                    <p className="text-xs text-slate-400">Capsule Ask is enabled once at least one resource in this capsule is ready.</p>
                  ) : null}
                  {itemAskError ? <p className="text-xs text-rose-300">{itemAskError}</p> : null}
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-300">
                    {itemAskAnswer || 'Answer will appear here.'}
                  </div>
                </section>
              </div>
            </aside>
          </div>
        </section>
      ) : (
        <section className="mx-4 mt-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 md:mx-8">
          <p className="text-sm text-slate-300">Selected item could not be opened.</p>
          <Link
            className="mt-4 inline-flex rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition hover:bg-slate-800"
            href={`/capsules/${capsuleId}`}
          >
            Back to Workspace
          </Link>
        </section>
      )}
    </AppShell>
  );
}
