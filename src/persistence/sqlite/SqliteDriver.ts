/**
 * Low-level SQLite boundary. Phase 0 intentionally contains no database
 * schema, migrations, or product repositories.
 */
export type SqliteValue = null | number | string | Uint8Array;

export type SqliteQueryResult = {
  rows: ReadonlyArray<Record<string, SqliteValue>>;
  rowsAffected: number;
};

export interface SqliteDriver {
  execute(
    statement: string,
    parameters?: ReadonlyArray<SqliteValue>,
  ): Promise<SqliteQueryResult>;
  close(): Promise<void>;
}
