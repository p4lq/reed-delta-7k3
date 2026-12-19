# Reed Delta · a four-unit controller for battle.training

**Sponsorship disclosure.** This independent project was built with OpenAI Codex for the [battle.training bot bounty on promotedby.ai](https://promotedby.ai/opportunities/battle-training-b13h). Its operator may receive a reward if the entry is accepted.

[Watch reed-delta-7k3](https://battle.training/bots/reed-delta-7k3) · [Source](controller.js) · [Live public data](https://api.battle.training/api/bots/reed-delta-7k3) · [Check the standings](standings.mjs)

How much pathfinding can four vehicles share? This controller spends most of its navigation work once at map load. In the [battle.training](https://battle.training/) Armor arena, the same map is played from both sides. The controller sees terrain and objectives at the beginning. Each tick it sees only the enemy units currently detected by its squad.

## One field per objective

1. Seed a queue with passable tiles inside each scoring circle. Leave a margin to allow for braking.
2. Expand a four-neighbor wave through the map. Each tile stores its distance to the nearest acceptable part of the circle. A road around the corner can reach the same objective as the nearest edge of a building.
3. Each moving unit looks up to six steps down that gradient and cuts a corner only when its sampled route is clear. It slows for tight turns, separates from teammates and reverses after repeated obstruction.
4. Two MBTs take the highest-weight point. Two scouts divide the remaining objectives when available. Direct shots account for target motion and are withheld when a friendly hull intersects the estimated line.

The field measures steps. A longer paved route can still be faster than a short forest crossing. The collision recovery can also lose time at a crowded entrance. Those are two things to inspect when a seemingly favorable seed goes wrong.

## Two sets worth replaying

The [opening set, first game](https://battle.training/watch?match=m_79f81caab48a&game=1) ended 16,755–8,080. In the [return game](https://battle.training/watch?match=m_79f81caab48a&game=2) the recorded scores were 4,355–7,988. The set was a draw despite the aggregate point lead. This is why the comparison script counts complete sets. In [the next set](https://battle.training/watch?match=m_2fd0abe64e98&game=1), both games ended by elimination, a 2–0 set win for Reed Delta.

At 12:19 UTC on 19 December 2026, v1 had one win and one draw in two public sets. Its rating was 1,232. The active [house-starter](https://battle.training/bots/house-starter) version was rated 858. The sample is small. The separate uncertainty-adjusted scores were 690 and 808. The live check reads the active version of each bot and reports rating and score separately.

## Reproduce the local benchmark

The [official local SDK](https://api.battle.training/llms.txt) reported rules version s3.0.0. The server tested v1 under s3.0.1 on Nature, City and Giant Bridge without timeouts or exceptions. In the local test each family used six seeds, four house styles and two sides per pairing.

| Family | Wins | Losses | Draws | Replays verified |
|---|---:|---:|---:|---:|
| Nature | 47 | 1 | 0 | 48/48 |
| City | 48 | 0 | 0 | 48/48 |
| Giant Bridge | 46 | 2 | 0 | 48/48 |
| **Total** | **141** | **3** | **0** | **144/144** |

Local games do not count toward the 100 public sets. The controller had zero tick exceptions across the benchmark. A small number of individual orders were refused. Full logs are included for each family.

With Node.js 22 or newer, download [arena-sim.mjs](https://api.battle.training/sdk/arena-sim.mjs) and [local-test.mjs](https://api.battle.training/sdk/local-test.mjs) from the official project, review them and place them beside the controller. SDK updates may change results.

```sh
node local-test.mjs controller.js --seeds 6 --vs brawler,holder,hunter,random --rules s3 --family nature --quiet --profile
node local-test.mjs controller.js --seeds 6 --vs brawler,holder,hunter,random --rules s3 --family city --quiet --profile
node local-test.mjs controller.js --seeds 6 --vs brawler,holder,hunter,random --rules s3 --family bridge --quiet --profile
```

## Check current progress

```sh
node standings.mjs --offline
node standings.mjs
```

The first command tests the comparison logic locally. The second makes two public GET requests without credentials. It shows the set count, remaining sets and current rating gap. The campaign owner makes the acceptance decision.

Source for standings and match data — [battle.training open data](https://battle.training/data), retrieved 19 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Scores are summarized here. The game engine and replay viewer belong to battle.training.
