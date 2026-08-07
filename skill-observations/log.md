# Skill Observations

### Observation 1: Validate host integration separately from skill content

**Status:** OPEN
**Date:** 2026-08-01
**Session context:** Migrating Claude Code plugins and skills into GitHub Copilot personal customizations.
**Skill:** New skill candidate: cross-host-skill-migration
**Type:** open-source
**Phase/Area:** Installation and verification

**Issue:** Valid `SKILL.md` bundles transferred cleanly, but Claude plugin caches, lifecycle hooks, tool names, install paths, and a published remote MCP endpoint did not transfer automatically. Structural validation alone would have left apparently installed but nonfunctional integrations.

**Suggested improvement:** Use a migration workflow that inventories self-contained skill content separately from plugin runtimes, maps host-specific tools and paths through a compatibility instruction, probes every MCP transport at its actual protocol boundary, and removes dead integrations rather than leaving misleading configuration.

**Principle:** Cross-host agent customization requires two independent checks: validate the declarative skill bundle, then validate every runtime integration in the destination host.

### Observation 2: Verify documented environment switches at the consumer

**Status:** OPEN
**Date:** 2026-08-02
**Session context:** Adding persistence, deployment assets, and setup documentation from an existing implementation plan.
**Skill:** executing-plans
**Type:** open-source
**Phase/Area:** Documentation and configuration verification

**Issue:** An approved spec described an environment variable as an active runtime switch, but the implementation selected the mode through a different variable. Copying the spec into deployment documentation would have produced a plausible but ineffective instruction.

**Suggested improvement:** Before documenting any environment variable from a plan, locate its runtime consumer and classify it as active, reserved, or missing. Document current behavior explicitly and route missing implementation back to scope rather than implying the switch works.

**Principle:** Configuration documentation is executable guidance; verify every named switch at the code path that consumes it.

### Observation 3: Verify motion-library test boundaries before component adoption

**Status:** OPEN
**Date:** 2026-08-02
**Session context:** Adding cross-platform press and navigation motion to an Expo 57 application with Jest Expo.
**Skill:** impeccable animate and test-driven-development
**Type:** open-source
**Phase/Area:** Frontend motion testing

**Issue:** React Native Reanimated 4.5 loaded native Worklets during Jest evaluation, while its packaged mock still traversed Reanimated internals and omitted `useReducedMotion`. A component test could not reach real press behavior until animation mechanics were isolated at the test boundary.

**Suggested improvement:** Before adopting a motion primitive across shared controls, run one focused component test in the repository's actual Jest preset. If native initialization leaks through, install a narrow boundary mock that replaces only timing/worklet mechanics and keeps Pressable accessibility and event behavior real.

**Principle:** Test animation semantics in-browser, but isolate native animation runtimes in unit tests so interaction behavior remains observable and portable.

### Observation 4: Measure motion at the live event boundary

**Status:** OPEN
**Date:** 2026-08-03
**Session context:** Verifying cross-platform press, tab, and route motion in an Expo application.
**Skill:** impeccable animate and test-driven-development
**Type:** open-source
**Phase/Area:** Frontend motion verification

**Issue:** Browser automation ran the inspected page as a hidden tab, which throttled animation frames and made valid timing animations appear frozen. Static transform samples could not distinguish frame throttling from a missing press handler, while the platform also introduced a separate 50 ms activation delay.

**Suggested improvement:** Test press motion in a real browser by measuring elapsed time from pointer-down to the first transformed style mutation, release outside the target to avoid navigation, and test reduced motion as a separate branch. Use screenshots for layout, not as the primary timing oracle.

**Principle:** Verify interaction motion at the event-to-render boundary with elapsed-time evidence; hidden-tab snapshots are not reliable timing tests.

### Observation 5: Exercise receiver-sensitive browser APIs through their default path

**Status:** OPEN
**Date:** 2026-08-03
**Session context:** Verifying premium loading states against delayed HTTP responses in an Expo web application.
**Skill:** systematic-debugging and test-driven-development
**Type:** open-source
**Phase/Area:** Browser integration testing

**Issue:** Injected Jest fetchers passed when called as an object method, but the default browser `fetch` failed with `Illegal invocation` because method access rebound its receiver from `window` to the API client. Demo mode and mock-only tests had bypassed the production path.

**Suggested improvement:** Wrap receiver-sensitive browser globals at the injection boundary and include one regression that constructs the client with its default dependency while emulating the native receiver requirement. Exercise that default path during browser QA, even when demo mode is the normal local workflow.

**Principle:** Dependency injection tests prove the contract of the substitute; one realistic default-path test must also prove the browser integration boundary.

### Observation 6: Verify mutable identity across source and cache boundaries

**Status:** OPEN
**Date:** 2026-08-03
**Session context:** Fixing profile renames that did not update previously hosted event cards and details.
**Skill:** systematic-debugging and test-driven-development
**Type:** open-source
**Phase/Area:** Cross-layer state consistency

**Issue:** The relational store joined events to current profile data, while the demo client copied host names into event snapshots and the UI retained those snapshots in a fresh query cache. Fixing only the source or only the cache could leave one navigation path stale.

**Suggested improvement:** For mutable identity displayed through denormalized view models, trace the value through persistence, in-memory substitutes, and client caches. Write one user-visible regression that crosses those boundaries, then update the authoritative derivation and synchronously reconcile active caches.

**Principle:** A mutable identity change is complete only when both future reads and already-cached views resolve to the new value.

### Observation 7: Keep test modules outside file-based route roots

**Status:** OPEN
**Date:** 2026-08-03
**Session context:** Adding authenticated viewer regressions to an Expo Router application with static web rendering.
**Skill:** test-driven-development and systematic-debugging
**Type:** open-source
**Phase/Area:** Test placement and production bundling

**Issue:** Jest suites under `src/app` passed in isolation, but Expo Router registered them as routes and imported Testing Library during server rendering. The browser test server returned HTTP 500 with `expect is not defined`, while unit tests gave no indication that test-only modules had entered the production route graph.

**Suggested improvement:** In file-based routers, treat the route root as production-only. Place screen tests in a sibling test directory, then validate both the test suite and a static route export so test tooling cannot silently become a deployable route.

**Principle:** A passing test does not prove test isolation; build the production route graph to verify test modules stay outside it.

### Observation 8: Reconcile transitive versions when restoring a language target

**Status:** OPEN
**Date:** 2026-08-03
**Session context:** Adding a maintained JWKS dependency to a Go 1.24 service.
**Skill:** executing-plans and systematic-debugging
**Type:** open-source
**Phase/Area:** Dependency management

**Issue:** Installing the latest top-level JWKS module raised the project's Go directive to 1.25. Downgrading only that module left its newer transitive `jwkset` and `x/time` versions selected, so the language target remained elevated despite the apparent downgrade.

**Suggested improvement:** When a dependency changes the required language version, inspect candidate module manifests and pin the complete incompatible portion of the graph. Verify the resulting module directive and run the existing suite before writing feature code.

**Principle:** Restoring a language target is a dependency-graph operation, not just a top-level version change.

### Observation 9: Assert visibility when navigation retains route DOM

**Status:** OPEN
**Date:** 2026-08-03
**Session context:** Adding browser coverage for Expo Router safety and account workflows.
**Skill:** test-driven-development and systematic-debugging
**Type:** open-source
**Phase/Area:** Browser integration assertions

**Issue:** An unblock workflow visibly removed a player row and rendered the empty state, but Playwright's `toHaveCount(0)` still found a hidden text node retained by the navigation DOM. The structural assertion misdiagnosed correct visible behavior as a cache race.

**Suggested improvement:** For route stacks that retain inactive or transitioned DOM, assert the user-visible state with `not.toBeVisible()` plus a positive replacement-state assertion. Reserve node-count assertions for privacy or DOM-removal requirements where hidden content itself is the defect.

**Principle:** Match browser assertions to the product contract: visibility proves what users can see, while DOM count proves structural removal.

### Observation 10: Resolve immutable artifacts after publication

**Status:** OPEN
**Date:** 2026-08-03
**Session context:** Auditing deployment and rollback documentation for a containerized release candidate.
**Skill:** executing-plans and verification-before-completion
**Type:** open-source
**Phase/Area:** Release artifact verification

**Issue:** A broad documentation review accepted a command that read `RepoDigests` from a locally built, unpushed image tag. That field may be empty until the image is published, leaving rollback instructions without a registry-resolvable immutable identifier.

**Suggested improvement:** Validate artifact commands at each lifecycle boundary: build, publish, resolve the digest from the authoritative registry, then deploy and rollback by that digest. Treat a local image ID and a mutable tag as distinct from a registry digest.

**Principle:** An immutable artifact identifier is deployable evidence only when the target delivery system can resolve it; verify rollback identifiers at the authoritative publication boundary.

### Observation 11: Audit startup failure roots independently

**Status:** OPEN
**Date:** 2026-08-04
**Session context:** Running accessibility and fail-closed release gates for a web-capable mobile app.
**Skill:** verification-before-completion and test-driven-development
**Type:** open-source
**Phase/Area:** Environment-boundary accessibility verification

**Issue:** An automated accessibility scan passed on the normal app route after a document title was added inside the ready branch, but a fresh production-mode probe found that the startup configuration-error branch still emitted an empty title.

**Suggested improvement:** Include each root render mode in release verification, especially startup errors, maintenance states, and authentication gates. Assert both the visible failure contract and document-level metadata rather than extrapolating from the happy path.

**Principle:** A root-level accessibility fix is complete only when every mutually exclusive startup branch owns the same required document metadata.

### Observation 12: Align test cache lifecycles with runner exit

**Status:** OPEN
**Date:** 2026-08-04
**Session context:** Diagnosing a green Mobile CI job whose Jest step retained the process for five minutes after all tests completed.
**Skill:** systematic-debugging and test-driven-development
**Type:** open-source
**Phase/Area:** Test-runner lifecycle and CI latency

**Issue:** All assertions finished in about 22 seconds, but test-created TanStack Query clients scheduled default five-minute garbage-collection timers for both query and mutation caches. `--detectOpenHandles` changed Jest's exit behavior without identifying the resource, and disabling only query GC left the mutation timer active.

**Suggested improvement:** Give test-owned cache clients an explicit non-retaining lifecycle for every cache type, assert those defaults in a focused regression, and measure the wall-clock duration of the exact CI command. Avoid `--forceExit`, which hides leaked resources and can discard asynchronous cleanup.

**Principle:** Test completion includes process lifecycle, not just passing assertions; configure every test-owned cache or scheduler so the runner can exit naturally.

### Observation 13: Let immutable service IDs resolve mutable project metadata

**Status:** OPEN
**Date:** 2026-08-07
**Session context:** Linking an Expo application to an existing EAS project selected by its project ID.
**Skill:** verification-before-completion and systematic-debugging
**Type:** open-source
**Phase/Area:** External project linkage

**Issue:** The repository's documented Expo owner and slug differed from the existing EAS project's current owner and slug. Linking by project ID exposed each mismatch sequentially; changing only the owner would still leave a plausible but invalid project configuration.

**Suggested improvement:** Link external projects by their immutable service ID first, treat the service-resolved owner and slug as authoritative, then validate every platform/profile through the provider CLI. Keep user-facing names and native identifiers separate from provider routing metadata.

**Principle:** When local project metadata conflicts with an immutable external project ID, resolve and validate the full provider identity before creating builds or changing unrelated application identifiers.

### Observation 14: Keep relative-time UI fixtures alive

**Status:** OPEN
**Date:** 2026-08-07
**Session context:** Repairing a Mobile CI regression where a stale-cache test began failing several days after its fixed event timestamp.
**Skill:** systematic-debugging and test-driven-development
**Type:** open-source
**Phase/Area:** Time-dependent test data

**Issue:** The test seeded cached events relative to a fixed date while the production discovery filter compared them with the real current time. The stale-data notice still rendered, but every cached event eventually became past and disappeared, making a previously green resilience test expire on the calendar.

**Suggested improvement:** Generate fixtures relative to the execution clock when exact dates are irrelevant to the contract. Freeze time only when labels or date boundaries are themselves under test, and keep those clocks local to avoid interfering with asynchronous query and retry behavior.

**Principle:** A test for relative-time behavior should own a relative clock; fixed timestamps silently turn stable regressions into future-dated failures.

### Observation 15: Audit local state from read-only cloud commands

**Status:** OPEN
**Date:** 2026-08-07
**Session context:** Inspecting Supabase project and preview-branch metadata without linking or mutating the remote project.
**Skill:** verification-before-completion
**Type:** open-source
**Phase/Area:** Cloud CLI repository hygiene

**Issue:** A read-only branch-list command created `supabase/.temp/linked-project.json` in the working tree. The file contained only project metadata, but the repository had no ignore rule for Supabase CLI state and could have committed it accidentally.

**Suggested improvement:** Check `git status` after provider CLI commands even when the remote operation is read-only. Inspect generated paths, add the provider's local cache directory to ignore rules, and remove only artifacts attributable to the current session.

**Principle:** Remote read-only does not imply local side-effect-free; verify the worktree after every cloud CLI boundary.

### Observation 16: Gate cloud mutations on top-level readiness

**Status:** OPEN
**Date:** 2026-08-07
**Session context:** Restoring and migrating a paused Supabase project before live persistence verification.
**Skill:** systematic-debugging and verification-before-completion
**Type:** open-source
**Phase/Area:** Cloud lifecycle readiness

**Issue:** Database metadata became reachable while the project still reported `COMING_UP`. Migration tooling ran during that transitional state and reported history that did not correspond to the stable project's `postgres` catalog.

**Suggested improvement:** Before any cloud schema mutation, require the provider's top-level project status to reach its documented healthy state, then resolve the target endpoint again. Treat component-level reachability as insufficient while the parent resource is still transitioning.

**Principle:** A reachable cloud component is not a stable mutation target; gate writes on the parent resource's authoritative healthy state.

### Observation 17: Verify provider actions in the authoritative catalog

**Status:** OPEN
**Date:** 2026-08-07
**Session context:** Applying and proving a Supabase migration after a restore lifecycle transition.
**Skill:** systematic-debugging and verification-before-completion
**Type:** open-source
**Phase/Area:** Cloud migration verification

**Issue:** Provider command success and migration-history output initially suggested the schema was applied, while direct catalog queries showed only the restored legacy table and no migration ledger. The false positive disappeared only after the stable database catalog, RLS flags, grants, functions, ledger row, and reviewed SQL hash were checked together.

**Suggested improvement:** Define catalog-level postconditions before running provider migrations. Afterward, query the stable target directly for expected objects and privileges, reconcile its migration ledger, and compare the stored migration hash with the reviewed local artifact.

**Principle:** Provider command success is not deployment evidence; verify the authoritative resource state and its exact artifact identity.

### Observation 18: Make Bash workflow helpers Windows-worktree aware

**Status:** OPEN
**Date:** 2026-08-07
**Session context:** Initializing a plan-scoped SDD workspace from a Windows Git worktree.
**Skill:** subagent-driven-development
**Type:** open-source
**Phase/Area:** Cross-platform helper execution

**Issue:** The SDD helper files had CRLF line endings, so WSL rejected the shebang as `bash\r`. After normalizing the script in memory, WSL Git still could not resolve the Windows absolute path stored in the linked worktree's `.git` file. Git for Windows Bash handled the worktree metadata correctly when the same helper was streamed through an in-memory CRLF normalizer.

**Suggested improvement:** Ship Bash helpers with enforced LF endings and document or provide a Windows launcher that prefers Git for Windows Bash for linked worktrees. The launcher should normalize legacy CRLF input in memory, preserving the installed skill files.

**Principle:** Cross-platform workflow helpers must match both the script format and the Git implementation that owns the worktree metadata.
