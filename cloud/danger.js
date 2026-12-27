// The danger of a race: one for everybody. It follows whoever is last with the same rules as in a run alone (the end of Run.step in src/core.js), so the last one is always the next to be caught, and being ahead is being safe.
// Every device works it out by itself from where the skiers are; nothing more is sent. The build puts this file into cloud.js; tools/race-sim.js plays races with it.
class Danger {
  constructor(R) { this.R = R; this.x = -R.gapStart; this.t = 0; this.at = 0; this.rest = 0; }
  step(d, x, lies, i) {                                  // x: where the last one is, whether that one lies in the snow, and in which leg of the way
    const R = this.R, T = this.t += d, gap = x - this.x; this.rest -= d; if (i > this.at) { this.at = i; if (i > 1) this.rest = R.rest; }   // when the last one reaches a new season it waits, for everybody
    const v = Math.max(R.snow + R.snowUp * (T + Math.min(T, R.late0) / 2), (i < 2 && gap > R.close) * R.pace * x / T), on = this.rest > 0 ? 0 : lies ? Math.min(230, v) : v;
    this.x = Math.max(this.x + on * d, Math.min(x - (i < 2 ? R.gapSnow : R.gapMax), this.x + 1200 * d));   // when somebody is caught, it does not jump to the next one: it runs there
  }
  // The other half: a crystal holds more energy for whoever is behind, so that one has a way to come back. (Crystals that are gone when somebody took them were tried in tools/race-sim.js: the first one takes them all, and nobody overtakes any more.)
  static more(behind) { return Math.min(2, Math.max(0, behind) / 1000); }
}
if (typeof module === 'object') module.exports = { Danger };
