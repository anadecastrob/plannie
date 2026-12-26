// Tipos mínimos do better-sqlite3 (o pacote não traz os seus e o @types não está
// instalado). Só o que o painel usa direto: lib/zerar.ts abre a cópia do banco
// só para leitura e confere antes de apagar.
declare module "better-sqlite3" {
  interface Statement {
    get(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
  }
  interface Options {
    readonly?: boolean;
    fileMustExist?: boolean;
  }
  class Database {
    constructor(filename: string, options?: Options);
    prepare(sql: string): Statement;
    pragma(sql: string, options?: { simple?: boolean }): unknown;
    close(): void;
  }
  export default Database;
}
