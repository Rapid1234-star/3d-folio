// Keep each suite isolated so later stages can reuse the same Vite server.
await import('./pads.mjs')
await import('./boot.mjs')
