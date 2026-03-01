'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useEffect, useMemo, useState } from 'react';
import { AppShell } from '../../components/app-shell';
import { CapsuleEditorModal } from '../../components/capsule-editor-modal';
import { CapsulePickerModal } from '../../components/capsule-picker-modal';
import { VideoPreviewModal } from '../../components/video-preview-modal';
import { api } from '../../lib/api';
import {
  CapsuleSummary,
  CreateCapsuleInput,
  PublishedCapsuleSummary,
  VideoSearchResponse,
  VideoSearchResult,
  WebSearchResponse,
} from '../../lib/types';

type ExploreTab = 'capsules' | 'video' | 'web';

type PendingAdd =
  | {
      kind: 'video';
      video: VideoSearchResult;
    }
  | {
      kind: 'web';
      sourceUrl: string;
      title: string;
      description: string;
    }
  | null;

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

export default function ExplorePage() {
  const [activeTab, setActiveTab] = useState<ExploreTab>('capsules');

  const [myCapsules, setMyCapsules] = useState<CapsuleSummary[]>([]);
  const [publishedCapsules, setPublishedCapsules] = useState<PublishedCapsuleSummary[]>([]);
  const [capsuleFilter, setCapsuleFilter] = useState('');
  const [capsulesLoading, setCapsulesLoading] = useState(true);
  const [capsulesError, setCapsulesError] = useState<string | null>(null);

  const [videoQuery, setVideoQuery] = useState('');
  const [videoSearchData, setVideoSearchData] = useState<VideoSearchResponse | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [loadingMoreVideos, setLoadingMoreVideos] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  const [webQuery, setWebQuery] = useState('');
  const [webSearchData, setWebSearchData] = useState<WebSearchResponse | null>(null);
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);

  const [saveMessage, setSaveMessage] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<VideoSearchResult | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pendingAdd, setPendingAdd] = useState<PendingAdd>(null);

  const refreshHubData = async () => {
    setCapsulesError(null);
    setCapsulesLoading(true);

    try {
      const [mine, published] = await Promise.all([
        api.listCapsules(),
        api.listPublishedCapsules(),
      ]);
      setMyCapsules(mine);
      setPublishedCapsules(published);
    } catch (error) {
      setCapsulesError(error instanceof Error ? error.message : 'Failed to load capsules');
    } finally {
      setCapsulesLoading(false);
    }
  };

  useEffect(() => {
    void refreshHubData();
  }, []);

  useEffect(() => {
    const onOpenCreate = () => setCreateOpen(true);
    window.addEventListener('icapsule:create-capsule', onOpenCreate);
    return () => window.removeEventListener('icapsule:create-capsule', onOpenCreate);
  }, []);

  const filteredPublishedCapsules = useMemo(() => {
    const term = capsuleFilter.trim().toLowerCase();
    if (!term) return publishedCapsules;

    return publishedCapsules.filter((capsule) => {
      const haystack = `${capsule.title} ${capsule.description} ${capsule.authorName}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [capsuleFilter, publishedCapsules]);

  const runVideoSearch = async (append: boolean) => {
    const query = videoQuery.trim();
    if (!query) return;

    setVideoError(null);
    setSaveMessage('');

    if (append) {
      setLoadingMoreVideos(true);
    } else {
      setVideoLoading(true);
    }

    try {
      const data = await api.search({
        query,
        mode: 'video',
        pageToken: append ? videoSearchData?.nextPageToken : undefined,
      });

      if (data.mode !== 'video') {
        throw new Error('Unexpected search response for video mode.');
      }

      setVideoSearchData((current) => {
        if (!append || !current) return data;
        return {
          ...data,
          results: [...current.results, ...data.results],
        };
      });
    } catch (error) {
      setVideoError(error instanceof Error ? error.message : 'Video search failed');
    } finally {
      if (append) {
        setLoadingMoreVideos(false);
      } else {
        setVideoLoading(false);
      }
    }
  };

  const runWebSearch = async () => {
    const query = webQuery.trim();
    if (!query) return;

    setWebError(null);
    setSaveMessage('');
    setWebLoading(true);

    try {
      const data = await api.search({ query, mode: 'web' });
      if (data.mode !== 'web') {
        throw new Error('Unexpected search response for web mode.');
      }
      setWebSearchData(data);
    } catch (error) {
      setWebError(error instanceof Error ? error.message : 'Web search failed');
    } finally {
      setWebLoading(false);
    }
  };

  const openVideoModal = (video: VideoSearchResult) => {
    setSelectedVideo(video);
    setVideoModalOpen(true);
  };

  const openPickerForVideo = (video: VideoSearchResult) => {
    setPendingAdd({ kind: 'video', video });
    setPickerOpen(true);
  };

  const openPickerForWebSource = (source: { title: string; url: string; description: string }) => {
    setPendingAdd({
      kind: 'web',
      sourceUrl: source.url,
      title: source.title,
      description: source.description,
    });
    setPickerOpen(true);
  };

  const addPendingToCapsules = async (selectedCapsules: CapsuleSummary[]) => {
    if (!pendingAdd || selectedCapsules.length === 0) return;
    const firstCapsuleTitle = selectedCapsules[0]?.title ?? 'selected capsule';

    setPickerLoading(true);
    try {
      if (pendingAdd.kind === 'video') {
        await Promise.all(
          selectedCapsules.map((capsule) =>
            api.createItem({
              capsuleId: capsule.id,
              type: 'youtube',
              sourceUrl: pendingAdd.video.watchUrl,
              videoId: pendingAdd.video.videoId,
              thumbnailUrl: pendingAdd.video.thumbnailUrl,
              title: pendingAdd.video.title,
              description: `Channel: ${pendingAdd.video.channel}`,
            }),
          ),
        );

        setSaveMessage(
          selectedCapsules.length === 1
            ? `Saved "${pendingAdd.video.title}" to "${firstCapsuleTitle}".`
            : `Saved "${pendingAdd.video.title}" to ${selectedCapsules.length} capsules.`,
        );
      } else {
        await Promise.all(
          selectedCapsules.map((capsule) =>
            api.createItem({
              capsuleId: capsule.id,
              type: 'article',
              sourceUrl: pendingAdd.sourceUrl,
              title: pendingAdd.title,
              description: pendingAdd.description,
            }),
          ),
        );

        setSaveMessage(
          selectedCapsules.length === 1
            ? `Saved "${pendingAdd.title}" to "${firstCapsuleTitle}".`
            : `Saved "${pendingAdd.title}" to ${selectedCapsules.length} capsules.`,
        );
      }

      setPickerOpen(false);
      setPendingAdd(null);
      setVideoModalOpen(false);
      setSelectedVideo(null);
      await refreshHubData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add content to selected capsules.';
      if (pendingAdd.kind === 'video') {
        setVideoError(message);
      } else {
        setWebError(message);
      }
    } finally {
      setPickerLoading(false);
    }
  };

  const createCapsule = async (input: CreateCapsuleInput) => {
    setCreateSaving(true);
    try {
      await api.createCapsule(input);
      await refreshHubData();
      setCreateOpen(false);
      setSaveMessage('Capsule created.');
    } finally {
      setCreateSaving(false);
    }
  };

  const formatDate = (value: string) => {
    if (!value) return '';
    return new Date(value).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <AppShell title="Explore">
      <section className="space-y-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-[0_12px_30px_rgba(2,6,23,0.28)] md:p-6">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-teal-400">Discovery Hub</p>
          <h3 className="text-xl font-semibold">Find capsules, videos, and web references</h3>
        </div>

        <div className="border-b border-slate-800/80">
          <div aria-label="Explore tabs" className="flex flex-wrap items-center gap-6" role="tablist">
            <button
              aria-selected={activeTab === 'capsules'}
              className={`-mb-px border-b-2 px-1 pb-3 pt-1 text-sm font-medium transition-colors ${
                activeTab === 'capsules'
                  ? 'border-teal-400 text-teal-200'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
              onClick={() => setActiveTab('capsules')}
              role="tab"
              type="button"
            >
              Capsules
            </button>
            <button
              aria-selected={activeTab === 'video'}
              className={`-mb-px border-b-2 px-1 pb-3 pt-1 text-sm font-medium transition-colors ${
                activeTab === 'video'
                  ? 'border-teal-400 text-teal-200'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
              onClick={() => setActiveTab('video')}
              role="tab"
              type="button"
            >
              Videos
            </button>
            <button
              aria-selected={activeTab === 'web'}
              className={`-mb-px border-b-2 px-1 pb-3 pt-1 text-sm font-medium transition-colors ${
                activeTab === 'web'
                  ? 'border-teal-400 text-teal-200'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
              onClick={() => setActiveTab('web')}
              role="tab"
              type="button"
            >
              Web
            </button>
          </div>
        </div>

        {saveMessage ? <p className="rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-sm text-teal-100">{saveMessage}</p> : null}

        <div className={activeTab === 'capsules' ? 'block space-y-4' : 'hidden space-y-4'}>
          <div className="flex flex-col gap-3 lg:flex-row">
            <input
              className="w-full rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-base outline-none transition focus:border-teal-500 lg:flex-1"
              onChange={(event) => setCapsuleFilter(event.target.value)}
              placeholder="Search published capsules"
              value={capsuleFilter}
            />
          </div>

          {capsulesError ? (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{capsulesError}</p>
          ) : null}

          {capsulesLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="animate-pulse rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <div className="aspect-video rounded-xl bg-slate-800" />
                  <div className="mt-3 h-4 rounded bg-slate-800" />
                  <div className="mt-2 h-3 w-2/3 rounded bg-slate-800" />
                </div>
              ))}
            </div>
          ) : filteredPublishedCapsules.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-sm text-slate-300">
              No published capsules found.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredPublishedCapsules.map((capsule) => (
                <Link
                  key={capsule.id}
                  className="group rounded-2xl border border-slate-800 bg-slate-900 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-[0_12px_25px_rgba(2,6,23,0.35)]"
                  href={`/explore/capsules/${capsule.id}` as Route}
                >
                  {capsule.coverImageUrl ? (
                    <img
                      alt={capsule.title}
                      className="aspect-video w-full rounded-xl border border-slate-800 object-cover"
                      src={capsule.coverImageUrl}
                    />
                  ) : (
                    <CapsuleFallbackCover hasItems={capsule.itemCount > 0} />
                  )}

                  <h4 className="mt-3 line-clamp-1 text-lg font-semibold">{capsule.title}</h4>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-400">{capsule.description || 'No description provided.'}</p>

                  <div className="mt-3 text-xs text-slate-400">
                    By {capsule.authorName}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span>{capsule.itemCount} items</span>
                    <span>Updated {formatDate(capsule.lastUpdatedAt)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className={activeTab === 'video' ? 'block space-y-4' : 'hidden space-y-4'}>
          <div className="flex flex-col gap-3 lg:flex-row">
            <input
              className="w-full rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-base outline-none transition focus:border-teal-500 lg:flex-1"
              onChange={(event) => setVideoQuery(event.target.value)}
              placeholder="Search videos on YouTube"
              value={videoQuery}
            />
            <button
              className="rounded-2xl bg-teal-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
              disabled={videoLoading}
              onClick={() => void runVideoSearch(false)}
              type="button"
            >
              {videoLoading ? 'Searching...' : 'Search'}
            </button>
          </div>

          {videoError ? <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{videoError}</p> : null}

          {videoLoading && !videoSearchData ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="animate-pulse rounded-2xl border border-slate-800 bg-slate-900 p-3">
                  <div className="aspect-video rounded-xl bg-slate-800" />
                  <div className="mt-3 h-4 rounded bg-slate-800" />
                  <div className="mt-2 h-3 w-2/3 rounded bg-slate-800" />
                </div>
              ))}
            </div>
          ) : videoSearchData ? (
            <div className="space-y-4">
              {videoSearchData.results.length === 0 ? (
                <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-sm text-slate-300">
                  No videos found for this query.
                </p>
              ) : (
                <div className="max-h-[72vh] overflow-y-auto pr-1">
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {videoSearchData.results.map((video) => (
                      <article
                        key={video.videoId}
                        className="rounded-2xl border border-slate-800 bg-slate-900 p-3 transition duration-200 hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-[0_12px_25px_rgba(2,6,23,0.35)]"
                      >
                        <button className="block w-full text-left" onClick={() => openVideoModal(video)} type="button">
                          <img
                            alt={video.title}
                            className="aspect-video w-full rounded-xl border border-slate-800 object-cover"
                            src={video.thumbnailUrl}
                          />
                          <h3 className="mt-3 line-clamp-2 text-sm font-semibold leading-5">{video.title}</h3>
                          <p className="mt-1 text-xs text-slate-400">{video.channel}</p>
                          <p className="mt-1 text-xs text-slate-500">{formatDate(video.publishedAt)}</p>
                        </button>

                        <div className="mt-3">
                          <button
                            className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-teal-400"
                            onClick={(event) => {
                              event.stopPropagation();
                              openPickerForVideo(video);
                            }}
                            type="button"
                          >
                            Add to Capsule
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {videoSearchData.nextPageToken ? (
                <button
                  className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-200 transition hover:bg-slate-800 disabled:opacity-60"
                  disabled={loadingMoreVideos}
                  onClick={() => void runVideoSearch(true)}
                  type="button"
                >
                  {loadingMoreVideos ? 'Loading...' : 'Load more videos'}
                </button>
              ) : null}
            </div>
          ) : (
            <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-sm text-slate-400">
              Search for video content and add it to your capsules.
            </p>
          )}
        </div>

        <div className={activeTab === 'web' ? 'block space-y-4' : 'hidden space-y-4'}>
          <div className="flex flex-col gap-3 lg:flex-row">
            <input
              className="w-full rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-base outline-none transition focus:border-teal-500 lg:flex-1"
              onChange={(event) => setWebQuery(event.target.value)}
              placeholder="Search web resources"
              value={webQuery}
            />
            <button
              className="rounded-2xl bg-teal-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
              disabled={webLoading}
              onClick={() => void runWebSearch()}
              type="button"
            >
              {webLoading ? 'Searching...' : 'Search'}
            </button>
          </div>

          {webError ? <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{webError}</p> : null}

          {webLoading && !webSearchData ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="animate-pulse rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <div className="h-4 rounded bg-slate-800" />
                  <div className="mt-2 h-3 w-2/3 rounded bg-slate-800" />
                  <div className="mt-3 h-3 rounded bg-slate-800" />
                </div>
              ))}
            </div>
          ) : webSearchData ? (
            webSearchData.sources.length === 0 ? (
              <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-sm text-slate-300">
                No web sources found for this query.
              </p>
            ) : (
              <div className="max-h-[72vh] space-y-3 overflow-y-auto pr-1">
                {webSearchData.sources.map((source) => (
                  <article key={source.url} className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                    <a className="line-clamp-2 text-sm font-semibold text-teal-300" href={source.url} rel="noreferrer" target="_blank">
                      {source.title || source.url}
                    </a>
                    <p className="mt-1 line-clamp-1 text-xs text-slate-500">{source.url}</p>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-300">{source.description || 'No description available.'}</p>
                    <button
                      className="mt-3 rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-teal-400"
                      onClick={() => openPickerForWebSource(source)}
                      type="button"
                    >
                      Add to Capsule
                    </button>
                  </article>
                ))}
              </div>
            )
          ) : (
            <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-sm text-slate-400">
              Search for web references and save useful links to capsules.
            </p>
          )}
        </div>
      </section>

      <VideoPreviewModal
        onAdd={async (video) => {
          openPickerForVideo(video);
        }}
        onClose={() => {
          setVideoModalOpen(false);
          setSelectedVideo(null);
        }}
        open={videoModalOpen}
        video={selectedVideo}
      />

      <CapsulePickerModal
        capsules={myCapsules}
        loading={pickerLoading}
        onClose={() => {
          if (pickerLoading) return;
          setPickerOpen(false);
          setPendingAdd(null);
        }}
        onSelectMany={addPendingToCapsules}
        open={pickerOpen}
      />

      <CapsuleEditorModal
        loading={createSaving}
        mode="create"
        onClose={() => setCreateOpen(false)}
        onSave={createCapsule}
        open={createOpen}
      />
    </AppShell>
  );
}
