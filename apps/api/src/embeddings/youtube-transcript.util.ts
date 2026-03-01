import { getJson } from 'serpapi';
import { RetryableTranscriptError } from './embeddings.errors.js';

export type YoutubeTranscriptFetchResult =
  | { ok: true; transcript: string; chapters: YoutubeTranscriptChapter[] }
  | { ok: false; reason: 'not_available' };

export type YoutubeTranscriptChapter = {
  chapter: string;
  start_ms: number;
  end_ms: number;
};

type SerpApiTranscriptEntry = {
  snippet?: unknown;
};

type SerpApiChapterEntry = {
  chapter?: unknown;
  start_ms?: unknown;
  end_ms?: unknown;
};

type SerpApiTranscriptResponse = {
  transcript?: unknown;
  chapters?: unknown;
  error?: unknown;
};

const normalizeText = (value: string) =>
  value
    .replace(/\s+/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();

const normalizeLine = (value: string) =>
  normalizeText(value)
    .replace(/\u200B/g, '');

const serializeForLog = (value: unknown) => {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

const isRetryableNetworkError = (error: unknown) => {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return message.includes('network')
    || message.includes('timed out')
    || message.includes('timeout')
    || message.includes('econnreset')
    || message.includes('enotfound')
    || message.includes('temporary')
    || message.includes('socket hang up')
    || message.includes('fetch failed')
    || message.includes('503')
    || message.includes('429')
    || message.includes('rate limit');
};

const isTranscriptUnavailableMessage = (message: string) => {
  const lowered = message.toLowerCase();
  return lowered.includes("hasn't returned any results")
    || lowered.includes('did not return any results')
    || lowered.includes('no transcript')
    || lowered.includes('captions are not available')
    || lowered.includes('transcript not available')
    || lowered.includes('transcript is disabled')
    || lowered.includes('could not retrieve transcript');
};

const isRetryableServiceMessage = (message: string) => {
  const lowered = message.toLowerCase();
  return lowered.includes('temporarily unavailable')
    || lowered.includes('try again')
    || lowered.includes('timeout')
    || lowered.includes('timed out')
    || lowered.includes('rate limit')
    || lowered.includes('too many requests')
    || lowered.includes('503')
    || lowered.includes('502')
    || lowered.includes('500');
};

const parseTranscriptLines = (response: SerpApiTranscriptResponse) => {
  if (!Array.isArray(response.transcript)) {
    return [];
  }

  const mergedLines: string[] = [];

  for (const rawEntry of response.transcript) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;

    const entry = rawEntry as SerpApiTranscriptEntry;
    if (typeof entry.snippet !== 'string') continue;

    const nextLines = entry.snippet
      .split('\n')
      .map((line) => normalizeLine(line))
      .filter(Boolean);

    if (nextLines.length === 0) {
      continue;
    }

    const maxOverlap = Math.min(mergedLines.length, nextLines.length);
    let overlap = 0;

    for (let size = maxOverlap; size > 0; size -= 1) {
      const mergedSlice = mergedLines.slice(-size);
      const nextSlice = nextLines.slice(0, size);
      const matches = mergedSlice.every((line, index) => line === nextSlice[index]);
      if (matches) {
        overlap = size;
        break;
      }
    }

    mergedLines.push(...nextLines.slice(overlap));
  }

  return mergedLines;
};

const extractSerpApiErrorMessage = (response: SerpApiTranscriptResponse) => {
  if (typeof response.error === 'string') {
    return response.error.trim();
  }
  if (response.error && typeof response.error === 'object') {
    return JSON.stringify(response.error);
  }
  return '';
};

const parseChapters = (response: SerpApiTranscriptResponse): YoutubeTranscriptChapter[] => {
  if (!Array.isArray(response.chapters)) {
    return [];
  }

  return response.chapters
    .flatMap((rawChapter) => {
      if (!rawChapter || typeof rawChapter !== 'object') {
        return [];
      }

      const chapter = rawChapter as SerpApiChapterEntry;
      if (typeof chapter.chapter !== 'string') {
        return [];
      }

      const start = Number(chapter.start_ms);
      const end = Number(chapter.end_ms);
      if (!Number.isFinite(start) || !Number.isFinite(end)) {
        return [];
      }

      return [{
        chapter: normalizeText(chapter.chapter),
        start_ms: start,
        end_ms: end,
      }];
    })
    .sort((a, b) => a.start_ms - b.start_ms);
};

const fetchTranscriptFromSerpApi = async (
  videoId: string,
  apiKey: string,
  type?: 'asr',
): Promise<YoutubeTranscriptFetchResult> => {
  let response: SerpApiTranscriptResponse;
  try {
    response = (await getJson({
      engine: 'youtube_video_transcript',
      api_key: apiKey,
      v: videoId,
      ...(type ? { type } : {}),
    })) as SerpApiTranscriptResponse;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (isRetryableNetworkError(error)) {
      throw new RetryableTranscriptError(`SerpApi transcript request failed: ${message}`);
    }

    throw new Error(`SerpApi transcript request failed: ${message}`);
  }

  // console.log(
  //   `[serpapi:youtube_video_transcript] videoId=${videoId} type=${type ?? 'default'} response=${serializeForLog(response)}`,
  // );

  const serpApiError = extractSerpApiErrorMessage(response);
  if (serpApiError) {
    if (isRetryableServiceMessage(serpApiError)) {
      throw new RetryableTranscriptError(`SerpApi transcript response error: ${serpApiError}`);
    }
    if (isTranscriptUnavailableMessage(serpApiError)) {
      return { ok: false, reason: 'not_available' };
    }

    return { ok: false, reason: 'not_available' };
  }

  const lines = parseTranscriptLines(response);
  if (lines.length === 0) {
    return { ok: false, reason: 'not_available' };
  }

  const chapters = parseChapters(response);

  return {
    ok: true,
    transcript: normalizeText(lines.join(' ')),
    chapters,
  };
};

export async function fetchYoutubeTranscript(videoId: string, apiKey: string): Promise<YoutubeTranscriptFetchResult> {
  const asrResult = await fetchTranscriptFromSerpApi(videoId, apiKey, 'asr');
  if (asrResult.ok) {
    return asrResult;
  }

  return fetchTranscriptFromSerpApi(videoId, apiKey);
}
