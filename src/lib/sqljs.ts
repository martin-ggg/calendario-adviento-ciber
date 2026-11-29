import initSqlJs, { type SqlJsStatic } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';

/**
 * SQLite real compilado a WebAssembly. Solo se descarga en los días que lo
 * importan (10 y 25): este módulo vive en el chunk de esos días.
 */
let loading: Promise<SqlJsStatic> | null = null;

export function getSql(): Promise<SqlJsStatic> {
  loading ??= initSqlJs({ locateFile: () => wasmUrl });
  return loading;
}
