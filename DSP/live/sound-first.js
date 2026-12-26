// The audio thread lacks a few things the plugin's loader expects. This file must be loaded first.
globalThis.performance ??= { now: () => Date.now() };
globalThis.crypto ??= { getRandomValues: a => { for (let i = 0; i < a.length; ++i) a[i] = Math.random() * 256; return a; } };
globalThis.URL ??= class { constructor (u) { this.href = String (u); } };      // only asked for a file name that is never fetched
