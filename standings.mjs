// Public reads only. Usage: node standings.mjs (Node 22+).
// Pass --offline to test parsing and the milestone calculation without a network.
import assert from 'node:assert/strict';
const names = ['reed-delta-7k3','house-starter'];
function active(profile, name) {
  assert.equal(profile.name, name);
  const list = profile.versions.filter(x => x.active);
  assert.equal(list.length, 1, 'Expected exactly one active controller');
  const { label, games, wins, losses, draws, rating, score, health } = list[0];
  for (const x of [games, wins, losses, draws, rating, score]) assert.ok(Number.isFinite(x));
  assert.equal(wins + losses + draws, games);
  return { name, label, sets: games, wins, losses, draws, rating, score,
           timeouts: health.timeouts, exceptions: health.exceptions };
}
function compare(bot, house) {
  return {
    setsLeftTo100: Math.max(0, 100 - bot.sets),
    ratingGap: bot.rating - house.rating,
    aboveStarter: bot.rating > house.rating,
    reachedBothTargets: bot.sets >= 100 && bot.rating > house.rating,
  };
}
async function read(name) {
  const response = await fetch('https://api.battle.training/api/bots/' + name,
    { signal: AbortSignal.timeout(18000), redirect: 'error' });
  if (!response.ok) throw Error('HTTP ' + response.status + ' for ' + name);
  return active(await response.json(), name);
}
if (process.argv.includes('--offline')) {
  // Synthetic input deliberately includes an older, stronger version.
  const item = { active:true, label:'current', games:100, wins:40, losses:45,
    draws:15, rating:901, score:830, health:{ timeouts:0, exceptions:0 } };
  const bot = active({name:names[0],versions:[{...item,active:false,rating:2000},item]},names[0]);
  assert.equal(bot.rating,901);
  assert.ok(compare(bot, {rating:900}).reachedBothTargets);
  assert.ok(!compare({...bot,sets:99},{rating:900}).reachedBothTargets);
  assert.ok(!compare(bot,{rating:901}).reachedBothTargets);
  assert.throws(()=>active({name:names[0],versions:[{...item,draws:0}]},names[0]));
  console.log('Offline checks passed');
} else {
  const [bot,house] = await Promise.all(names.map(read));
  console.log(JSON.stringify({ asOf:new Date().toISOString(), bot, house, ...compare(bot,house) },null,2));
}
