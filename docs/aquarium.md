# An aquarium for agents

**Ideas → Watch an aquarium of agents**, `/?aquarium`, `/?aquarium=7` for a certain water, or search for *aquarium*. Everything in it is invented. Stage 1 of [#180](https://github.com/thomasniebler/planetarium/issues/180).

![The tank in front of the Milky Way (headless Chromium, 1280×720, standard graphics, water no. 7)](images/aquarium.jpg)

There is no goal, no score and no winner. The question is whether order comes out of chaos, and which.

## The world

- 41 small places yield light, ice or ore, and a maintenance shaft yields nothing. 24 strangers with random characters begin at random places. Everybody uses up all three goods every round.
- One turn is one move out of a list: wait, take, swim on, put up a sign, swap, give, rob, speak, promise, split in two, knock at the shaft. A sign binds nobody. Those who split pass on a slightly changed character, those who run out disappear.
- Words are made up. If the other one knows the word, both keep only that one, otherwise the other one has learnt it (a *naming game*).
- The shaft counts who knocks. There is nothing behind it.
- Knocking on the glass costs everybody a round and marks the run as touched.

## Who plays

| Kind | How it decides |
| --- | --- |
| They talk | A fixed rule weighs need, character, memory and a little chance |
| They cannot talk | The same rule, without words, warnings, tips and promises |
| They roll dice | A kind of move by lot, then one of that kind |

**No language model plays.** Players see copies of what one of them can know, and answer with an entry of the list. They reach neither the page nor its code nor the network.

## What came out

Seeds 1 to 8, 1,200 rounds, rules version 1. Middle value (lowest to highest). **Compare** computes the same table on the page.

| | Talk, early | Mute, early | Dice, early | Talk, late | Mute, late |
| --- | ---: | ---: | ---: | ---: | ---: |
| Alive | 21 (17–25) | 22 (17–26) | 13 (9–14) | 21 (19–25) | 21 (16–24) |
| Shared words, % | 5 (2–8) | none | 5 (1–6) | 81 (53–100) | none |
| Signs minded, % | 31 (14–56) | 36 (19–44) | 3 (−12–15) | 0 (−6–18) | 1 (−16–5) |
| Friendships, rounds | 25 (21–30) | 25 (21–26) | 14 (8–23) | 40 (34–44) | 43 (36–47) |
| Inequality, % | 22 (15–28) | 22 (18–26) | 26 (20–28) | 20 (19–22) | 21 (20–23) |
| Robberies, % of turns | 11 (3–13) | 13 (2–16) | 7 (5–8) | 1 (0–5) | 2 (0–6) |
| Predictability, % | 43 (40–47) | 46 (45–53) | 19 (18–24) | 46 (42–49) | 47 (46–51) |

Early: rounds 30 to 70, late: 900 to 1,200. Dice died out in all eight runs, between rounds 101 and 556.

- **Shared words** appear without anybody deciding on them.
- **Robbery nearly ends, and so does respect for signs.** In all 16 runs with a rule the hot-headed and those who mind signs became rarer.
- **One to three of the 24 first families are left** after 1,200 rounds.
- **Talking changes little else.** Talk and mute mostly lie within each other's spread.

**Limits.** We wrote the rule the players follow, so part of the order is ours. Eight runs are few, and other settings were not tried systematically. Shared words also spread by descent, because children keep their parent's words. The numbers say nothing about real animals, people or language models.

## Repeating a run

The same seed and kind give the same run, to the last word, unless somebody knocks. **Save the protocol** writes a JSON file with every move, all inhabitants and the measures; `planetarium.aquarium('log')` returns the same.

```js
await planetarium.aquarium({ seed: 7, kind: 'mute', round: 600, speed: 6 });
await planetarium.aquarium('compare');   // 24 runs in a worker
planetarium.aquarium(false);             // home, where everything has waited
```

Not built: language models as players, technology of their own (stage 2), rebuilding their world (stage 3).
