/// <reference types="vite/client" />

declare module 'virtual:tech-stack-icons' {
  export type TechStackCatalogKey = 'react' | 'typescript' | 'motion' | 'css3';
  export type TechStackVariant = 'light' | 'dark' | 'grayscale';
  export const TECH_STACK_SVGS: Record<TechStackCatalogKey, Record<TechStackVariant, string>>;
}
