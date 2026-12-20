export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
  meta: ApiMeta;
}

// Failure shape is UNVERIFIED until checked against the backend.
export interface ApiFailure {
  ok: false;
  error?: { code?: string; message?: string; [key: string]: unknown };
  meta?: Partial<ApiMeta>;
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;
