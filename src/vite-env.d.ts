/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vanillajs" />

// Images imported with the Figma Make "figma:asset/<file>" scheme (see vite.config.ts).
declare module 'figma:asset/*' {
  const src: string;
  export default src;
}
