export class DeveloperSessionUnavailableError extends Error {
  readonly status: number;
  constructor(
    message: string,
    status: number,
  ) {
    super(message);
    this.name = 'DeveloperSessionUnavailableError';
    this.status = status;
  }
}
