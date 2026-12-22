import type { ProgressStore } from '../src/types';
export function mergeStores(a: ProgressStore | null, b: ProgressStore): ProgressStore;
export function mergeStores(a: ProgressStore, b: ProgressStore | null): ProgressStore;
