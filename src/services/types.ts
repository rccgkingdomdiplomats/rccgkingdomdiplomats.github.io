export type Row = { id: string } & Record<string, any>;
export type Where = [field: string, op: '==' | 'array-contains', value: unknown];
export interface ListOptions { where?: Where[]; orderBy?: [string, 'asc' | 'desc']; limit?: number; after?: unknown }
export interface AuthUser { uid: string; email: string; emailVerified: boolean }
export interface Backend {
  configured: boolean;
  onAuth(cb: (user: AuthUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  signUp(email: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  get(col: string, id: string): Promise<Row | null>;
  list(col: string, options?: ListOptions): Promise<{ rows: Row[]; cursor: unknown }>;
  listen(col: string, options: ListOptions, cb: (rows: Row[]) => void, onError: (e: Error) => void): () => void;
  count(col: string, where: Where[]): Promise<number>;
  newId(col: string): string;
  set(col: string, id: string, data: Record<string, unknown>, merge?: boolean): Promise<void>;
  update(col: string, id: string, data: Record<string, unknown>): Promise<void>;
  remove(col: string, id: string): Promise<void>;
  now(): unknown;
  timestamp(date: Date): unknown;
}
