# The Universe That Forgot Itself

Two families of probes leave the Earth as one, part at Barnard's Star and meet again at Ross 248, after the Earth has
fallen silent. They remember it differently. Open **Experiments → Civilizations → Watch them meet**, `/?encounter`
(`/?encounter=newest` for the other rule) or `await planetarium.encounter('evidence')`.

**Invented:** the probes, their speed (0.1 c), their logs and the end of the Earth's transmissions. The swarms are drawn
half a light-year apart to be seen at all. **Real:** the stars, their distances, and so every delay. The stars stand still:
their own motion over the 378 years is left out.

`src/galaxy/lineages.js` holds the model, without a clock, chance or a page. `encounter(sites)` flies the fixed recipe and
returns `carried` (what each family has in its log) and, apart from it, `observer` (what only the reader knows).
Receptions come from `observe()` of the [signal model](civilizations.md).

## What persuades a probe that the other is family?

A shared, unbroken log. Every entry seals all entries before it, so two logs with the same seal share everything up to
there; the last such entry is the last shared ancestor. A log that was changed, or that began elsewhere, is no kin and
nothing is merged. The seal is a toy checksum (FNV-1a): it shows the idea and would not stop a forger.

## Two rules

| Rule | How | Seen from outside |
|---|---|---|
| Newest memory wins | Keep the entry written down later | 1 right, 3 wrong |
| Follow the evidence | Compare what was received, where and when. Without evidence keep both | 3 right, 1 left open |

One recipe made to show a difference, not a proof that one rule is better. The second needs the raw receptions to
have been kept, and it can end without an answer. `reconcile(a, b, rule)` gets the two carried logs and nothing else;
`judge()` compares with the truth afterwards. Run `node --test tests/lineages.test.mjs`.
