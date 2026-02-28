'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '../../../../components/app-shell';
import { api } from '../../../../lib/api';
import { PublishedCapsuleDetail } from '../../../../lib/types';

export default function PublishedCapsulePage() {
  const params = useParams<{ id: string }>();
  const capsuleId = params.id;

  const [data, setData] = useState<PublishedCapsuleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!capsuleId) return;

    setLoading(true);
    setError(null);
    void api.getPublishedCapsule(capsuleId)
      .then((response) => setData(response))
      .catch((nextError) => {
        setError(nextError instanceof Error ? nextError.message : 'Failed to load published capsule');
      })
      .finally(() => setLoading(false));
  }, [capsuleId]);

  const formatDate = (value: string) => new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <AppShell title="Published Capsule">
      <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 md:p-6">
        <div className="flex items-center justify-between">
          <Link className="text-sm text-teal-300 transition hover:text-teal-200" href="/explore">
            Back to Explore
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            <div className="h-56 animate-pulse rounded-2xl bg-slate-800" />
            <div className="h-6 animate-pulse rounded bg-slate-800" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-800" />
          </div>
        ) : error ? (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>
        ) : data ? (
          <>
            {data.capsule.coverImageUrl ? (
              <img
                alt={data.capsule.title}
                className="aspect-video w-full rounded-2xl border border-slate-800 object-cover"
                src={data.capsule.coverImageUrl}
              />
            ) : null}

            <div>
              <h2 className="text-2xl font-semibold">{data.capsule.title}</h2>
              <p className="mt-2 text-sm text-slate-300">{data.capsule.description || 'No description provided.'}</p>
              <p className="mt-2 text-xs text-slate-400">
                By {data.capsule.authorName} · {data.capsule.itemCount} items · Updated {formatDate(data.capsule.lastUpdatedAt)}
              </p>
            </div>

            {data.capsule.tags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {data.capsule.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs text-teal-100">
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="space-y-3">
              <h3 className="text-lg font-semibold">Items</h3>
              {data.items.length === 0 ? (
                <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-sm text-slate-400">No items in this capsule yet.</p>
              ) : (
                data.items.map((item) => (
                  <article key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="line-clamp-2 text-sm font-semibold">{item.title}</h4>
                        <p className="mt-1 text-xs uppercase text-slate-500">{item.type}</p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-500">{formatDate(item.createdAt)}</span>
                    </div>
                    {item.description ? <p className="mt-2 text-sm text-slate-300">{item.description}</p> : null}
                    {item.sourceUrl ? (
                      <a className="mt-2 inline-block text-sm text-teal-300" href={item.sourceUrl} rel="noreferrer" target="_blank">
                        {item.sourceUrl}
                      </a>
                    ) : null}
                  </article>
                ))
              )}
            </div>
          </>
        ) : null}
      </section>
    </AppShell>
  );
}
