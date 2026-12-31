/** Minimal Cloudflare D1 runtime types (zero @cloudflare/workers-types dependency needed). */
export interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  meta?: { changes?: number };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

export interface WorkerEnv {
  DB?: D1Database;
  NVIDIA_API_KEY_1?: string;
  NVIDIA_API_KEY_2?: string;
  NVIDIA_API_KEYS?: string;
  NVIDIA_API_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  SESSION_SECRET?: string;
  APP_ORIGIN?: string;
  ADMIN_EMAILS?: string;
  ADMIN_EXPORT_TOKEN?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  RESEND_REPLY_TO?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
}
