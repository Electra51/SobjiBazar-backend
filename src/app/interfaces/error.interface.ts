export interface TErrorSources {
  path: string;
  message: string;
}

export interface TErrorResponse {
  success: boolean;
  message: string;
  error?: unknown;
  errorSource?: TErrorSources[];
}
