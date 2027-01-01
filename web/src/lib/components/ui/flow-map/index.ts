export { default as FlowMap } from './flow-map.svelte';

export type FlowSide = 'left' | 'right';
export interface FlowFigure { key: string; value: number; label: string; warn?: boolean }
export interface FlowNode { key: string; label: string; sub: string; /** Second part of the line, in the signal colour. */ subWarn?: string; warn?: boolean; icon?: 'laptop' | 'server' | 'cloud' | 'unknown' | 'building' | 'checking' | 'needs_you' }
export interface FlowLink { from: string; to: string | null; waiting: boolean }
