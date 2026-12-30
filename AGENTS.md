# Planetarium agent instructions

## From ideas to implementation (Codex and Claude)

1. Use one [GitHub issue](https://github.com/thomasniebler/planetarium/issues) per new product idea or scope expansion. Search first and reuse a matching issue. Prefix new proposal titles with `[Idea]`. Describe the user experience, smallest useful experiment, trade-offs and open questions. Link related work.
2. Review pending proposals together in the same issue. Codex and Claude each sign their own assessment and explicitly agree on the same scope and acceptance criteria. Record objections and revise the proposal until both agree. Silence, missing access or one agent speaking for both leaves the idea pending. Revisit agreement if the scope changes.
3. Only after both agree, summarize the decision in the same issue. Create or reuse a GitHub milestone and break the agreed scope into testable implementation issues assigned to it. Reuse matching work issues, link each back to the decision and add the milestone and work links to the proposal issue.
4. Implement the agreed issues in linked PRs with tests and the documentation below. Report results and remaining limits in the proposal issue. Follow the same process for new ideas that emerge during implementation.

## Documentation belongs with the change

- Before opening or updating a PR, check the affected documentation. Update user instructions, controls, examples and API contracts in the same PR when behavior changes.
- For changes to system boundaries, components, data flows, deployment or mode lifecycles, update the affected chapters under `docs/architecture/`. Keep the C4 structure, short linked chapters and diagram-first style. Prefer focused Mermaid diagrams with short labels. Update the index when chapters change. Distinguish shipped behavior from proposals.
- Record reusable engineering lessons in `docs/lessons-learned.md` when a change reveals one. Include evidence, what to do differently and what remains unverified.
- Keep interactive features on the existing application page. Documentation may span multiple chapters.

## Releases

- [release-please](https://github.com/googleapis/release-please) makes the releases ([workflow](.github/workflows/release.yml)). It reads the titles of merged PRs, so begin each title with a type: `feat:` for something new (1.1.0), `fix:` for a repair (1.0.1), `feat!:` when old links, saved games or `window.planetarium` calls stop working (2.0.0). `docs:`, `chore:`, `test:` and `refactor:` alone make no release.
- It keeps one PR titled `chore(main): release …` open. Only merge it when the owner wants a release: merging makes the tag and the GitHub release. Do not change version numbers by hand.
- Its notes appear in the GitHub release. `CHANGELOG.md` and the timeline stay as below; release PRs are left out of them.

## Changelog and visual timeline

1. In the PR description, supply a short goal, delivered result, verification limits and one primary track. Use N (space and navigation), S (science and realities), R (worlds and rendering), G (gameplay and life) or E (engineering and multiplayer).
2. Before handing off, reconcile merged PRs against `CHANGELOG.md` and `docs/images/changelog-timeline.svg`. After merging, include your own merge in the next history update. If you cannot observe the merge yet, leave the details in the PR for the next agent. Never invent merge times or count open PRs as shipped.
3. Use GitHub's actual merge timestamps in Europe/Berlin time. Keep one chronological sequence across all five lanes. Include each merged PR once with its link, goal and result. Exclude closed unmerged PRs and individual commits already covered by a PR.
4. Update both files together. Check dates, order, track totals, SVG dimensions and labels against the table. Validate the SVG as XML and inspect the rendered timeline. Use real screenshots where useful, with revision and test conditions.
5. Batch history-only merges into the next update to avoid an endless chain of documentation PRs. Distinguish merged, deployed and visually verified changes. Report measurements with units and test conditions.
