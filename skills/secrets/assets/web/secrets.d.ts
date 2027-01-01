// Types for secrets.js and for what a secret receives. MIT.
export type Detail = Record<string, unknown>;
export type Go = (detail?: Detail) => Promise<boolean>;
export type Listen = (type: string, fn: (event: any) => void, opts?: AddEventListenerOptions) => void;
export type Find = (go: Go, tools: { listen: Listen; signal: AbortSignal }) => void | (() => void);
type When = { when?: (event: any, el: Element) => unknown };

export type Trigger =
  | ({ by: "hold"; on: string; ms?: number } & When)
  | ({ by: "taps"; on: string; times?: number } & When)
  | ({ by: "count"; on: string; times: number; event?: string; keep?: boolean } & When)
  | ({ by: "wiggle"; on: string; turns?: number; px?: number } & When)
  | { by: "word"; word: string }
  | { by: "shake" };

export interface Stage {
  root: HTMLDivElement;
  calm: boolean;
  signal: AbortSignal;
  wait(ms: number): Promise<void>;
  loop(draw: (ms: number) => boolean | void): Promise<void>;
  move(el: Element, frames: Keyframe[], opts: number | KeyframeAnimationOptions): Animation;
  still(el: Element, hold?: number): Promise<void>;
  buzz(pattern: number | number[]): boolean;
  thump(els: Element | Element[], ms?: number, strength?: number): void;
  sound(): { ctx: AudioContext; out: GainNode } | null;
  note(hz: number, o?: { at?: number; secs?: number; shape?: OscillatorType; vol?: number }): boolean;
  pluck(hz: number, o?: { at?: number; secs?: number; vol?: number; bright?: number }): boolean;
  noise(o?: { at?: number; secs?: number; hz?: number; to?: number; vol?: number }): boolean;
  sample(url: string, o?: { at?: number; vol?: number; rate?: number }): Promise<boolean>;
  /** From the trigger: what was touched, and where. */
  el?: Element;
  x?: number;
  y?: number;
}

export interface Secret {
  id: string;
  find: Trigger | Find;
  load: () => Promise<{ default: (stage: any) => Promise<void> }>;
  max?: number;
  hours?: [number, number];
}

export function blocked(o?: { noGo?: () => boolean; allow?: string; path?: () => string }): string;
export function start(o: {
  on: boolean;
  secrets: Secret[];
  noGo?: () => boolean;
  allow?: string;
  path?: () => string;
  muted?: () => boolean;
  volume?: () => number;
  layer?: string;
  stage?: () => Promise<any>;
  now?: () => Date;
  debug?: boolean;
}): () => void;
