export class RetryableTranscriptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RetryableTranscriptError';
  }
}
