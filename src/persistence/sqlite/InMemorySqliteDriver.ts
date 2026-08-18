import type {
  SqliteDriver,
  SqliteQueryResult,
  SqliteValue,
} from './SqliteDriver';

/**
 * A deliberately non-persistent placeholder for wiring and tests. It records
 * statements but does not parse SQL or create product tables.
 */
export class InMemorySqliteDriver implements SqliteDriver {
  readonly statements: Array<{
    statement: string;
    parameters: ReadonlyArray<SqliteValue>;
  }> = [];

  async execute(
    statement: string,
    parameters: ReadonlyArray<SqliteValue> = [],
  ): Promise<SqliteQueryResult> {
    this.statements.push({ statement, parameters });

    return { rows: [], rowsAffected: 0 };
  }

  async close(): Promise<void> {
    this.statements.length = 0;
  }
}
