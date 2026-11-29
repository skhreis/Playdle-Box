// Just enough of node's typings for the simulation runner (the app has no @types/node).
declare const __dirname: string;
declare const process: { argv: string[]; exitCode?: number };
declare function require(id: string): unknown;

declare module 'fs' {
  export function readdirSync(dir: string): string[];
}
declare module 'path' {
  export function join(...parts: string[]): string;
}
