import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import { Logger } from '@nestjs/common';
import { RetryableTranscriptError } from './embeddings.errors.js';
import { EmbeddingsService } from './embeddings.service.js';
import {
  EMBEDDINGS_QUEUE_NAME,
  PROCESS_RESOURCE_INGEST_JOB,
  PROCESS_YOUTUBE_TRANSCRIPT_JOB,
  ProcessResourceIngestJobPayload,
  ProcessYoutubeTranscriptJobPayload,
} from './embeddings.queue.js';

@Processor(EMBEDDINGS_QUEUE_NAME)
export class EmbeddingsProcessor {
  private readonly logger = new Logger(EmbeddingsProcessor.name);

  constructor(private readonly embeddingsService: EmbeddingsService) {}

  @Process(PROCESS_YOUTUBE_TRANSCRIPT_JOB)
  async processYoutubeTranscript(job: Job<ProcessYoutubeTranscriptJobPayload>) {
    return this.runJob(job, () => this.embeddingsService.processYoutubeTranscriptJob(job.data));
  }

  @Process(PROCESS_RESOURCE_INGEST_JOB)
  async processResourceIngest(job: Job<ProcessResourceIngestJobPayload>) {
    return this.runJob(job, () => this.embeddingsService.processResourceIngestJob(job.data));
  }

  private async runJob(
    job: Job<ProcessYoutubeTranscriptJobPayload | ProcessResourceIngestJobPayload>,
    handler: () => Promise<void>,
  ) {
    try {
      await handler();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown queue processor error';
      const resourceId = job.data.resourceId;

      if (error instanceof RetryableTranscriptError) {
        const configuredAttempts = Number(job.opts.attempts ?? 1);
        const attemptNumber = job.attemptsMade + 1;
        const isFinalAttempt = attemptNumber >= configuredAttempts;

        this.logger.warn(
          `[${resourceId}] transcript_retryable_error (attempt ${attemptNumber}/${configuredAttempts}): ${message}`,
        );

        if (isFinalAttempt) {
          await this.embeddingsService.markFailedProcessing(
            resourceId,
            `Retryable transcript failure after ${attemptNumber} attempts: ${message}`,
            'failed_processing',
          );
        }

        throw error;
      }

      this.logger.error(
        `[${resourceId}] ingestion_job_failed: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
