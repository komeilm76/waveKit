// jsdom polyfills only apply to DOM environments; `// @vitest-environment node` files (the DOM-less
// SSR audit) must run without them.
if (typeof window !== 'undefined') await import('../../../test/support/jsdom.ts')
export {}
