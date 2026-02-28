'use client';

import { VideoSearchResult } from '../lib/types';
import { Modal } from './modal';

type VideoPreviewModalProps = {
  open: boolean;
  video: VideoSearchResult | null;
  onClose: () => void;
  onAdd: (video: VideoSearchResult) => Promise<void>;
};

export function VideoPreviewModal({ open, video, onClose, onAdd }: VideoPreviewModalProps) {
  if (!video) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={video.title}
      footer={(
        <button
          className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-60"
          onClick={() => void onAdd(video)}
          type="button"
        >
          Add Video to Capsule
        </button>
      )}
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-300">{video.channel}</p>
        <div className="aspect-video overflow-hidden rounded-xl border border-slate-700 bg-black">
          <iframe
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="h-full w-full"
            loading="lazy"
            src={video.embedUrl}
            title={video.title}
          />
        </div>
      </div>
    </Modal>
  );
}
