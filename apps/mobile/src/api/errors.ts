export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class ApiTimeoutError extends ApiError {
  constructor() {
    super(408, 'request_timeout', 'The request took too long. Check your connection and try again.');
    this.name = 'ApiTimeoutError';
  }
}

export class ApiSessionExpiredError extends ApiError {
  constructor(code: string, message: string) {
    super(401, code, message);
    this.name = 'ApiSessionExpiredError';
  }
}

export class ApiNetworkError extends ApiError {
  constructor() {
    super(0, 'network_unavailable', 'The network is unavailable. Check your connection and try again.');
    this.name = 'ApiNetworkError';
  }
}