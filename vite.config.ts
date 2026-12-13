import { defineConfig, type Plugin } from 'vite'

/** Dev only: a local stand-in for the party finder's public brokers (?relay=dev) — every message to every page on this
 *  dev server. Tests of the LAN party run without the internet's brokers and relays (src/net/devbus.ts). */
function partyRelay(): Plugin {
  return {
    name: 'dbu-party-relay',
    apply: 'serve',
    configureServer(server) {
      server.ws.on('dbu:bus', (data) => server.ws.send('dbu:bus', data))
    },
  }
}

export default defineConfig({
  base: './',
  build: { sourcemap: true, outDir: 'dist', chunkSizeWarningLimit: 1200 },
  server: { port: 5417 },
  plugins: [partyRelay()],
})
