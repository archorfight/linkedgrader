// Types for the stand-in in index.js — same contract as lib/shipsite-funnel.d.ts
// (platform-owned; the sibling .d.ts wins over this one when that file exists).
export declare const eventAliases: Readonly<Record<string, string>>;
export declare function installShipsiteFunnel(track: (name: string, props: Record<string, string | number | boolean>) => void, mayReport?: () => boolean): unknown;
