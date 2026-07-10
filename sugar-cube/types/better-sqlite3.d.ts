declare module 'better-sqlite3' {
  export interface DatabaseRow {
    [key: string]: unknown;
  }

  export interface DatabaseStatement<T = DatabaseRow> {
    get(...params: unknown[]): T | undefined;
    all(...params: unknown[]): T[];
    run(...params: unknown[]): { changes: number; lastInsertRowid: number };
  }

  export class Database {
    constructor(filename: string, options?: unknown);
    pragma(statement: string): unknown;
    exec(sql: string): void;
    prepare<T = DatabaseRow>(sql: string): DatabaseStatement<T>;
    close(): void;
  }

  export default Database;
}
