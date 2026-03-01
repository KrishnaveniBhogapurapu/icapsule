import { OpenAIEmbeddings } from '@langchain/openai';
import type {
  Index,
  PineconeRecord,
  RecordMetadata,
  RecordMetadataValue,
} from '@pinecone-database/pinecone';

export type TranscriptChunk = {
  chunkIndex: number;
  textChunk: string;
};

type ChunkMetadata = {
  resource_id: string;
  item_id: string;
  video_id: string;
  user_id: string;
  capsule_id: string;
  item_type: 'youtube' | 'article' | 'document';
  title: string;
  textChunk: string;
  chunk_index: number;
};

const TOKEN_ESTIMATE_MULTIPLIER = 1.3;

const estimateWordCountFromTokens = (tokens: number) => Math.max(1, Math.floor(tokens / TOKEN_ESTIMATE_MULTIPLIER));

export function chunkTranscriptByTokenEstimate(
  transcript: string,
  options: {
    minTokensPerChunk?: number;
    maxTokensPerChunk?: number;
    overlapTokens?: number;
  } = {},
): TranscriptChunk[] {
  const minTokens = options.minTokensPerChunk ?? 500;
  const maxTokens = options.maxTokensPerChunk ?? 900;
  const overlapTokens = options.overlapTokens ?? 120;

  const words = transcript.split(/\s+/).map((word) => word.trim()).filter(Boolean);
  if (words.length === 0) return [];

  const maxWordsPerChunk = estimateWordCountFromTokens(maxTokens);
  const minWordsPerChunk = estimateWordCountFromTokens(minTokens);
  const overlapWords = Math.min(estimateWordCountFromTokens(overlapTokens), Math.floor(maxWordsPerChunk / 2));
  const step = Math.max(1, maxWordsPerChunk - overlapWords);

  const chunks: TranscriptChunk[] = [];

  for (let start = 0; start < words.length; start += step) {
    const end = Math.min(words.length, start + maxWordsPerChunk);
    const slice = words.slice(start, end);
    if (slice.length === 0) continue;

    if (slice.length < minWordsPerChunk && chunks.length > 0) {
      const last = chunks[chunks.length - 1];
      if (last) {
        last.textChunk = `${last.textChunk} ${slice.join(' ')}`.trim();
      }
      break;
    }

    chunks.push({
      chunkIndex: chunks.length,
      textChunk: slice.join(' ').trim(),
    });

    if (end >= words.length) break;
  }

  return chunks.filter((chunk) => chunk.textChunk.length > 0);
}

export async function upsertTranscriptEmbeddingsToPinecone(input: {
  embeddings: OpenAIEmbeddings;
  namespace: Index<RecordMetadata>;
  resourceId: string;
  videoId: string;
  userId: string;
  capsuleId: string;
  itemType: 'youtube' | 'article' | 'document';
  title: string;
  chunks: TranscriptChunk[];
}) {
  if (input.chunks.length === 0) {
    return [];
  }

  const vectors = await input.embeddings.embedDocuments(input.chunks.map((chunk) => chunk.textChunk));
  const records: Array<PineconeRecord<RecordMetadata>> = input.chunks.map((chunk, idx) => {
    const values = vectors[idx];
    if (!values) {
      throw new Error(`Embedding vector missing for chunk ${chunk.chunkIndex}`);
    }

    const metadata: ChunkMetadata = {
      resource_id: input.resourceId,
      item_id: input.resourceId,
      video_id: input.videoId,
      user_id: input.userId,
      capsule_id: input.capsuleId,
      item_type: input.itemType,
      title: input.title,
      textChunk: chunk.textChunk,
      chunk_index: chunk.chunkIndex,
    };

    return {
      id: `${input.resourceId}_${chunk.chunkIndex}`,
      values,
      metadata: metadata as Record<string, RecordMetadataValue>,
    };
  });

  await input.namespace.upsert(records);
  return records;
}
