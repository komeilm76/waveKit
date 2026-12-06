import { defineMain } from '@storybook/vue3-vite/node'

export default defineMain({
  framework: '@storybook/vue3-vite',
  stories: ['../src/**/*.mdx', '../src/**/*.stories.ts'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  core: { disableTelemetry: true },
  async viteFinal(config) {
    // vite.config.ts is a *library* build; Storybook builds an app, so drop lib mode.
    if (config.build) {
      delete config.build.lib
      if (config.build.rollupOptions) delete config.build.rollupOptions.external
    }
    config.server = { ...config.server, host: '0.0.0.0', allowedHosts: true }
    return config
  },
})
