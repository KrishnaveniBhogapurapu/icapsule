'use client';

import { useEffect, useState } from 'react';
import { Modal } from './modal';

type AddContentMode = 'menu' | 'youtube' | 'web' | 'document';

type AddYoutubeInput = {
  title: string;
  sourceUrl: string;
  description?: string;
};

type AddWebInput = {
  title: string;
  sourceUrl: string;
  description?: string;
};

type AddDocumentInput = {
  title: string;
  description?: string;
  file: File;
};

type AddContentModalProps = {
  open: boolean;
  loading: boolean;
  onClose: () => void;
  onAddYoutube: (input: AddYoutubeInput) => Promise<void>;
  onAddWeb: (input: AddWebInput) => Promise<void>;
  onAddDocument: (input: AddDocumentInput) => Promise<void>;
};

const extractYouTubeTitleFallback = (url: string) => {
  try {
    const parsed = new URL(url);
    const videoId = parsed.searchParams.get('v');
    return videoId ? `YouTube Video ${videoId}` : 'YouTube Video';
  } catch {
    return 'YouTube Video';
  }
};

const extractDomain = (url: string) => {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'Web Resource';
  }
};

export function AddContentModal({
  open,
  loading,
  onClose,
  onAddYoutube,
  onAddWeb,
  onAddDocument,
}: AddContentModalProps) {
  const [mode, setMode] = useState<AddContentMode>('menu');
  const [error, setError] = useState<string | null>(null);

  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [youtubeTitle, setYoutubeTitle] = useState('');
  const [youtubeDescription, setYoutubeDescription] = useState('');

  const [webUrl, setWebUrl] = useState('');
  const [webTitle, setWebTitle] = useState('');
  const [webDescription, setWebDescription] = useState('');

  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentTitle, setDocumentTitle] = useState('');
  const [documentDescription, setDocumentDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode('menu');
    setError(null);
    setYoutubeUrl('');
    setYoutubeTitle('');
    setYoutubeDescription('');
    setWebUrl('');
    setWebTitle('');
    setWebDescription('');
    setDocumentFile(null);
    setDocumentTitle('');
    setDocumentDescription('');
  }, [open]);

  const submitYoutube = async () => {
    if (!youtubeUrl.trim()) {
      setError('YouTube URL is required.');
      return;
    }

    setError(null);
    await onAddYoutube({
      sourceUrl: youtubeUrl.trim(),
      title: youtubeTitle.trim() || extractYouTubeTitleFallback(youtubeUrl),
      description: youtubeDescription.trim() || undefined,
    });
  };

  const submitWeb = async () => {
    if (!webUrl.trim()) {
      setError('Web URL is required.');
      return;
    }

    setError(null);
    await onAddWeb({
      sourceUrl: webUrl.trim(),
      title: webTitle.trim() || extractDomain(webUrl),
      description: webDescription.trim() || undefined,
    });
  };

  const submitDocument = async () => {
    if (!documentFile) {
      setError('Document file is required.');
      return;
    }

    setError(null);
    await onAddDocument({
      file: documentFile,
      title: documentTitle.trim() || documentFile.name,
      description: documentDescription.trim() || undefined,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Content"
      footer={(
        <>
          {mode !== 'menu' ? (
            <button
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-200 transition hover:bg-slate-800"
              onClick={() => {
                setError(null);
                setMode('menu');
              }}
              type="button"
            >
              Back
            </button>
          ) : null}
          <button
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-200 transition hover:bg-slate-800"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          {mode === 'youtube' ? (
            <button
              className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
              disabled={loading}
              onClick={() => void submitYoutube()}
              type="button"
            >
              {loading ? 'Adding...' : 'Add Video'}
            </button>
          ) : null}
          {mode === 'web' ? (
            <button
              className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
              disabled={loading}
              onClick={() => void submitWeb()}
              type="button"
            >
              {loading ? 'Adding...' : 'Add Link'}
            </button>
          ) : null}
          {mode === 'document' ? (
            <button
              className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
              disabled={loading}
              onClick={() => void submitDocument()}
              type="button"
            >
              {loading ? 'Uploading...' : 'Upload Document'}
            </button>
          ) : null}
        </>
      )}
    >
      {mode === 'menu' ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <button
            className="rounded-xl border border-slate-700 bg-slate-950/60 p-4 text-left transition hover:border-teal-500/50 hover:bg-slate-900"
            onClick={() => setMode('youtube')}
            type="button"
          >
            <p className="text-sm font-semibold text-slate-100">Add YouTube Video</p>
            <p className="mt-1 text-xs text-slate-400">Save a video using its URL.</p>
          </button>
          <button
            className="rounded-xl border border-slate-700 bg-slate-950/60 p-4 text-left transition hover:border-teal-500/50 hover:bg-slate-900"
            onClick={() => setMode('web')}
            type="button"
          >
            <p className="text-sm font-semibold text-slate-100">Add Web Link</p>
            <p className="mt-1 text-xs text-slate-400">Save articles and references.</p>
          </button>
          <button
            className="rounded-xl border border-slate-700 bg-slate-950/60 p-4 text-left transition hover:border-teal-500/50 hover:bg-slate-900"
            onClick={() => setMode('document')}
            type="button"
          >
            <p className="text-sm font-semibold text-slate-100">Upload Document</p>
            <p className="mt-1 text-xs text-slate-400">Upload a file with S3-backed storage.</p>
          </button>
        </div>
      ) : null}

      {mode === 'youtube' ? (
        <div className="space-y-3">
          <input
            className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setYoutubeUrl(event.target.value)}
            placeholder="YouTube URL"
            value={youtubeUrl}
          />
          <input
            className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setYoutubeTitle(event.target.value)}
            placeholder="Title (optional)"
            value={youtubeTitle}
          />
          <textarea
            className="min-h-24 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setYoutubeDescription(event.target.value)}
            placeholder="Description (optional)"
            value={youtubeDescription}
          />
        </div>
      ) : null}

      {mode === 'web' ? (
        <div className="space-y-3">
          <input
            className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setWebUrl(event.target.value)}
            placeholder="Web URL"
            value={webUrl}
          />
          <input
            className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setWebTitle(event.target.value)}
            placeholder="Title (optional)"
            value={webTitle}
          />
          <textarea
            className="min-h-24 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setWebDescription(event.target.value)}
            placeholder="Description (optional)"
            value={webDescription}
          />
        </div>
      ) : null}

      {mode === 'document' ? (
        <div className="space-y-3">
          <input
            accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-slate-200"
            onChange={(event) => {
              const nextFile = event.target.files?.[0] ?? null;
              setDocumentFile(nextFile);
              if (nextFile && !documentTitle) {
                setDocumentTitle(nextFile.name);
              }
            }}
            type="file"
          />
          <input
            className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setDocumentTitle(event.target.value)}
            placeholder="Title (optional)"
            value={documentTitle}
          />
          <textarea
            className="min-h-24 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
            onChange={(event) => setDocumentDescription(event.target.value)}
            placeholder="Description (optional)"
            value={documentDescription}
          />
          {documentFile ? (
            <p className="text-xs text-slate-400">
              Selected: {documentFile.name} ({Math.ceil(documentFile.size / 1024)} KB)
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
    </Modal>
  );
}

