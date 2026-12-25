/// <reference types="vite/client" />

declare const __CAC_ABI__: string;
declare const __CAC_VERSION__: string;
declare const __CAC_PLATFORM__: 'web' | 'windows' | 'android' | 'ipados';
declare const __CAC_NATIVE__: boolean;
declare const __CAC_CI__: boolean;
declare const __CAC_BUILD_ID__: string;

declare module 'virtual:tech-stack-icons' {
  export type TechStackCatalogKey = 'react' | 'typescript' | 'motion' | 'css3';
  export type TechStackVariant = 'light' | 'dark' | 'grayscale';
  export const TECH_STACK_SVGS: Record<TechStackCatalogKey, Record<TechStackVariant, string>>;
}
