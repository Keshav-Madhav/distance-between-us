import { defineConfig, type Plugin } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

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
  // (DBU_LAN=1: tools/lan.sh — the playtest build over HTTPS to the whole network, for a LAN party on real devices
  //  before a push. A self-signed certificate: each device accepts the warning once.)
  plugins: [partyRelay(), ...(process.env.DBU_LAN ? [basicSsl()] : [])],
})
