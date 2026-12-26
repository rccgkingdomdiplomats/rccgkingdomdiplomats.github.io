export interface BackupFile {
  exportedAt?: string;
  organizationId?: string;
  data: Record<string, { id?: string }[]>;
}

export interface BackupComparison {
  collection: string;
  inFile: number;
  now: number;
  /** In the file but no longer in the app (deleted since, or lost). */
  missingNow: number;
  /** In the app but not in the file (created after the backup). */
  newerThanFile: number;
}

/** Checks that a parsed value looks like a backup this app produced. Returns an error message, or null when valid. */
export function validateBackup(value: unknown): string | null {
  const v = value as BackupFile | null;
  if (!v || typeof v !== 'object' || typeof v.data !== 'object' || v.data === null) return 'This is not a backup file from this app.';
  for (const [col, rows] of Object.entries(v.data)) {
    if (!Array.isArray(rows)) return `The list "${col}" in this file is damaged.`;
    if (rows.some((r) => !r || typeof r.id !== 'string')) return `Some records in "${col}" have no id, so the file looks damaged.`;
  }
  return null;
}

export function compareBackup(file: BackupFile, current: Record<string, { id?: string }[]>): BackupComparison[] {
  return Object.entries(file.data).map(([collection, rows]) => {
    const live = new Set((current[collection] ?? []).map((r) => r.id));
    const saved = new Set(rows.map((r) => r.id));
    return {
      collection,
      inFile: rows.length,
      now: live.size,
      missingNow: [...saved].filter((id) => !live.has(id)).length,
      newerThanFile: [...live].filter((id) => !saved.has(id)).length,
    };
  });
}
