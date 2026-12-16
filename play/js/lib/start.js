// Where a song opens: the first place where the band is in and stays in for a while (about seven phrases, the first ones counting most), so the
// first thing anyone does on the table can be heard. The song itself still begins at bar 1 (⏮).
export function openBar(song) {
  const n = song.numCells, len = Math.min(7, Math.max(1, Math.floor(n / 3))), on = [];
  for (let c = 0; c < n; c++) on.push(song.stems.reduce((k, s) => k + (s.cells[c] && s.cells[c].rms > -45 ? 1 : 0), 0));
  let best = 0, score = -1;
  for (let c = 0; c + len <= n; c += 2) { let s = 0; for (let i = 0; i < len; i++) s += on[c + i] * (1.5 - i / len); if (s > score * 1.04) { score = s; best = c; } }
  return best * song.barsPerCell;
}
