## eslint-plugin-mocha 12.1.0 (January 2, 2027)

### Bug Fixes

* Fix crash in `valid-test-title` and `valid-suite-title` with an empty `message` ([#831](https://github.com/lo1tuma/eslint-plugin-mocha/pull/831))
* Keep statements separate in `consistent-interface`, `no-exports`, and `no-root-hooks` edits ([#830](https://github.com/lo1tuma/eslint-plugin-mocha/pull/830))
* Recognize stored `done.bind()` in nested functions in `handle-done-callback` ([#828](https://github.com/lo1tuma/eslint-plugin-mocha/pull/828))
* Keep skipped tests skipped in `no-nested-suites` suggestions ([#827](https://github.com/lo1tuma/eslint-plugin-mocha/pull/827))
* Keep statements separate in `consistent-structure` and `no-nested-suites` suggestions ([#826](https://github.com/lo1tuma/eslint-plugin-mocha/pull/826))
* Follow objects that change after they are created in `handle-done-callback` ([#823](https://github.com/lo1tuma/eslint-plugin-mocha/pull/823))
* Recognize functions added to objects in `handle-done-callback` ([#821](https://github.com/lo1tuma/eslint-plugin-mocha/pull/821))
* Follow calls to unknown parent classes in `handle-done-callback` ([#819](https://github.com/lo1tuma/eslint-plugin-mocha/pull/819))
* Follow `this` in object methods and parent classes in `handle-done-callback` ([#818](https://github.com/lo1tuma/eslint-plugin-mocha/pull/818))
* Recognize `done` in objects used in nested functions ([#817](https://github.com/lo1tuma/eslint-plugin-mocha/pull/817))
* Follow private methods in `handle-done-callback` ([#816](https://github.com/lo1tuma/eslint-plugin-mocha/pull/816))
* Ignore unknown keys in `additionalCustomNames` ([#815](https://github.com/lo1tuma/eslint-plugin-mocha/pull/815))
* Fix false reports of `no-done-twice` in tests with many different paths ([#812](https://github.com/lo1tuma/eslint-plugin-mocha/pull/812))
* Recognize `done` in class fields ([#814](https://github.com/lo1tuma/eslint-plugin-mocha/pull/814))
* Follow class methods in `handle-done-callback` ([#808](https://github.com/lo1tuma/eslint-plugin-mocha/pull/808))
* Follow variables that are assigned more than once in `handle-done-callback` ([#807](https://github.com/lo1tuma/eslint-plugin-mocha/pull/807))
* Accept `done` stored in a variable outside the test in `handle-done-callback` ([#806](https://github.com/lo1tuma/eslint-plugin-mocha/pull/806))
* Fix false reports of `no-done-twice` when `done` moves to another variable on some paths ([#805](https://github.com/lo1tuma/eslint-plugin-mocha/pull/805))
* Fix suggestions of `no-return-and-done` and `no-return-from-async` to keep a `return` that ends a loop ([#798](https://github.com/lo1tuma/eslint-plugin-mocha/pull/798))
* Fix suggestions of `no-return-and-done` that change or break the surrounding code ([#799](https://github.com/lo1tuma/eslint-plugin-mocha/pull/799))
* Follow functions stored in local objects in `handle-done-callback` ([#801](https://github.com/lo1tuma/eslint-plugin-mocha/pull/801))
* Recognize `done` in nested objects and arrays in `handle-done-callback` ([#800](https://github.com/lo1tuma/eslint-plugin-mocha/pull/800))
* Report pending tests with a `null` or `void` callback in `no-pending-tests` ([#802](https://github.com/lo1tuma/eslint-plugin-mocha/pull/802))
* Report promises in unused variables and accept promises passed in objects in `no-async-in-sync-tests` ([#803](https://github.com/lo1tuma/eslint-plugin-mocha/pull/803))
* Recognize constructors, event handlers and bound functions as hand-offs of `done` in `handle-done-callback` ([#795](https://github.com/lo1tuma/eslint-plugin-mocha/pull/795))
* Report code after `done` when a name refers to `done` on some paths in `no-code-after-done` ([#794](https://github.com/lo1tuma/eslint-plugin-mocha/pull/794))
* Report pending tests with template literal or concatenated titles in `no-pending-tests` ([#793](https://github.com/lo1tuma/eslint-plugin-mocha/pull/793))
* Recognize chained configuration calls in `limit-retries`, `limit-slow`, `limit-timeout` and `no-setup-in-suite` ([#792](https://github.com/lo1tuma/eslint-plugin-mocha/pull/792))
* Recognize combined and wrapped promises in `no-async-in-sync-tests` ([#791](https://github.com/lo1tuma/eslint-plugin-mocha/pull/791))
* Report values returned from nested statements in `no-return-and-done` and `no-return-from-async` ([#790](https://github.com/lo1tuma/eslint-plugin-mocha/pull/790))
* Accept `this.skip()` as completion in `handle-done-callback` ([#789](https://github.com/lo1tuma/eslint-plugin-mocha/pull/789))
* Report functions that call each other without reaching `done` in `handle-done-callback` ([#788](https://github.com/lo1tuma/eslint-plugin-mocha/pull/788))
* Recognize indirect `done` calls and named callbacks in `handle-done-callback`, `no-done-twice` and `no-code-after-done` ([#783](https://github.com/lo1tuma/eslint-plugin-mocha/pull/783))
* Fix false reports around `try` statements in `handle-done-callback`, `no-done-twice` and `no-code-after-done` ([#782](https://github.com/lo1tuma/eslint-plugin-mocha/pull/782))
* Fix false reports for arrow functions returning a promise in `no-async-in-sync-tests` ([#781](https://github.com/lo1tuma/eslint-plugin-mocha/pull/781))
* Report tests and suites inside top-level blocks in `no-top-level-tests` and `max-top-level-suites` ([#778](https://github.com/lo1tuma/eslint-plugin-mocha/pull/778))
* Ignore suites in `no-async-and-done` ([#780](https://github.com/lo1tuma/eslint-plugin-mocha/pull/780))
* Fix detection of asynchronous tests in `no-synchronous-tests` ([#779](https://github.com/lo1tuma/eslint-plugin-mocha/pull/779))
* Fix `done` alias tracking in `handle-done-callback`, `no-done-twice` and `no-code-after-done` ([#777](https://github.com/lo1tuma/eslint-plugin-mocha/pull/777))
* Fix endless loop in `no-code-after-done` and `no-done-twice` ([#773](https://github.com/lo1tuma/eslint-plugin-mocha/pull/773))
* Detect async work on synchronous paths in `no-async-in-sync-tests` ([#761](https://github.com/lo1tuma/eslint-plugin-mocha/pull/761))
* Preserve directive prologues in Mocha editor suggestions ([#760](https://github.com/lo1tuma/eslint-plugin-mocha/pull/760))
* Match Mocha callback mode for default and rest parameters ([#759](https://github.com/lo1tuma/eslint-plugin-mocha/pull/759))
* Preserve lexical scope for direct `eval()` in `no-mocha-arrows` ([#756](https://github.com/lo1tuma/eslint-plugin-mocha/pull/756))
* Preserve statement boundaries in `no-setup-in-suite` suggestions ([#758](https://github.com/lo1tuma/eslint-plugin-mocha/pull/758))
* Preserve root hook bindings in `no-root-hooks` ([#757](https://github.com/lo1tuma/eslint-plugin-mocha/pull/757))
* Read promise-like types through getAwaitedType when the checker has no getPromisedTypeOfPromise ([#753](https://github.com/lo1tuma/eslint-plugin-mocha/pull/753))
* Detect statically equal titles in `no-identical-title` ([#745](https://github.com/lo1tuma/eslint-plugin-mocha/pull/745))
* Resolve wrapped Mocha calls and chained configuration calls ([#746](https://github.com/lo1tuma/eslint-plugin-mocha/pull/746))
* Track suite callback bodies in `no-setup-in-suite` ([#744](https://github.com/lo1tuma/eslint-plugin-mocha/pull/744))
* Guard `no-pending-tests` alias suggestions ([#743](https://github.com/lo1tuma/eslint-plugin-mocha/pull/743))
* Preserve lexical bindings in `no-mocha-arrows` ([#742](https://github.com/lo1tuma/eslint-plugin-mocha/pull/742))
* Keep `no-async-suite` fixes syntactically valid ([#741](https://github.com/lo1tuma/eslint-plugin-mocha/pull/741))
* Preserve line comments in `no-mocha-arrows` block fixes ([#740](https://github.com/lo1tuma/eslint-plugin-mocha/pull/740))
* Report aliased `.only` calls in `no-exclusive-tests` ([#739](https://github.com/lo1tuma/eslint-plugin-mocha/pull/739))
* Skip `no-mocha-arrows` autofix for callbacks that use `super` ([#738](https://github.com/lo1tuma/eslint-plugin-mocha/pull/738))
* 🐛 Fix no-mocha-arrows autofix for parenthesized concise bodies ([#728](https://github.com/lo1tuma/eslint-plugin-mocha/pull/728))

### Enhancements

* Add Mocha rule suggestions and harden existing fixes ([#747](https://github.com/lo1tuma/eslint-plugin-mocha/pull/747))

### Dependency Upgrades

* Update ESLint presets and remove arrow-fixer and settings suppressions ([#770](https://github.com/lo1tuma/eslint-plugin-mocha/pull/770))
* ⬆️ Update Linting-related dependencies ([#613](https://github.com/lo1tuma/eslint-plugin-mocha/pull/613))
* Update Packtory and enforce package checks ([#669](https://github.com/lo1tuma/eslint-plugin-mocha/pull/669))
* ⬆️ Update dependency globals to v17.15.1 ([#769](https://github.com/lo1tuma/eslint-plugin-mocha/pull/769), [#725](https://github.com/lo1tuma/eslint-plugin-mocha/pull/725), [#695](https://github.com/lo1tuma/eslint-plugin-mocha/pull/695), [#656](https://github.com/lo1tuma/eslint-plugin-mocha/pull/656), [#627](https://github.com/lo1tuma/eslint-plugin-mocha/pull/627), [#593](https://github.com/lo1tuma/eslint-plugin-mocha/pull/593), [#592](https://github.com/lo1tuma/eslint-plugin-mocha/pull/592), [#569](https://github.com/lo1tuma/eslint-plugin-mocha/pull/569))
* ⬆️ Update dependency type-fest to v6 ([#712](https://github.com/lo1tuma/eslint-plugin-mocha/pull/712), [#639](https://github.com/lo1tuma/eslint-plugin-mocha/pull/639), [#623](https://github.com/lo1tuma/eslint-plugin-mocha/pull/623))
* ⬆️ Update dependency @types/estree to v1.0.11 ([#722](https://github.com/lo1tuma/eslint-plugin-mocha/pull/722), [#690](https://github.com/lo1tuma/eslint-plugin-mocha/pull/690))

### Code Refactoring

* Type ESLint rule options in their rule contexts ([#820](https://github.com/lo1tuma/eslint-plugin-mocha/pull/820))
* Reuse checked AST conversion for references and member expressions ([#785](https://github.com/lo1tuma/eslint-plugin-mocha/pull/785))
* Avoid duplicate TypeScript checker lookups in `no-async-in-sync-tests` ([#776](https://github.com/lo1tuma/eslint-plugin-mocha/pull/776))
* Speed up Mocha rule analysis and benchmark all rules with TypeScript ([#774](https://github.com/lo1tuma/eslint-plugin-mocha/pull/774))
* Separate Mocha call recognition from reference discovery ([#772](https://github.com/lo1tuma/eslint-plugin-mocha/pull/772))
* Fix lint errors in Mocha rule edits ([#754](https://github.com/lo1tuma/eslint-plugin-mocha/pull/754))

### Build-Related

* Fix lint and surviving mutants in `no-mocha-arrows` ([#771](https://github.com/lo1tuma/eslint-plugin-mocha/pull/771))
* Stop counting repeated `RuleTester` cases as killed mutants ([#766](https://github.com/lo1tuma/eslint-plugin-mocha/pull/766))
* Update `@enormora/tsconfig-node` to `0.0.3` ([#710](https://github.com/lo1tuma/eslint-plugin-mocha/pull/710))
* Adopt `@enormora/tsconfig-node` ([#709](https://github.com/lo1tuma/eslint-plugin-mocha/pull/709))

## eslint-plugin-mocha 12.0.2 (August 3, 2026)

### Bug Fixes

* Fix `handle-done-callback` for object property callbacks ([#561](https://github.com/lo1tuma/eslint-plugin-mocha/pull/561))

### Dependency Upgrades

* Update type-fest to 5.8.0
* Update dependency globals to v17.8.0 ([#552](https://github.com/lo1tuma/eslint-plugin-mocha/pull/552))

## eslint-plugin-mocha 12.0.1 (July 28, 2026)

### Bug Fixes

* Fix `handle-done-callback` for nested callback handoffs ([#549](https://github.com/lo1tuma/eslint-plugin-mocha/pull/549))

## eslint-plugin-mocha 12.0.0 (July 27, 2026)

### Breaking Changes

* Rename `no-return-and-callback` to `no-return-and-done` ([#467](https://github.com/lo1tuma/eslint-plugin-mocha/pull/467))
* Adjust `recommended` config defaults ([#466](https://github.com/lo1tuma/eslint-plugin-mocha/pull/466))
* Rename no-synchronous-tests option to allowedAsyncMethods ([#449](https://github.com/lo1tuma/eslint-plugin-mocha/pull/449))
* Rename no-setup-in-describe to no-setup-in-suite ([#447](https://github.com/lo1tuma/eslint-plugin-mocha/pull/447))
* Rename no-hooks-for-single-case to no-hooks-for-single-child ([#448](https://github.com/lo1tuma/eslint-plugin-mocha/pull/448))
* Move no-sibling-hooks functionality into consistent-structure ([#441](https://github.com/lo1tuma/eslint-plugin-mocha/pull/441))
* Rename no-global-tests to no-top-level-tests ([#434](https://github.com/lo1tuma/eslint-plugin-mocha/pull/434))
* Rename no-top-level-hooks to no-root-hooks ([#433](https://github.com/lo1tuma/eslint-plugin-mocha/pull/433))
* Rename named-import interface setting from exports to require ([#432](https://github.com/lo1tuma/eslint-plugin-mocha/pull/432))
* Require ESLint v10.2.0 ([#425](https://github.com/lo1tuma/eslint-plugin-mocha/pull/425))

### Bug Fixes

* Fix no-sibling-hooks nested function false positives ([#439](https://github.com/lo1tuma/eslint-plugin-mocha/pull/439))
* Fix no-mocha-arrows fixer for commented concise bodies ([#430](https://github.com/lo1tuma/eslint-plugin-mocha/pull/430))
* Don’t flag usage of non-configured mocha interface methods ([#431](https://github.com/lo1tuma/eslint-plugin-mocha/pull/431))
* Declare rules as JS-only ([#426](https://github.com/lo1tuma/eslint-plugin-mocha/pull/426))
* Guard the no-async-suite fixer against await expressions ([#417](https://github.com/lo1tuma/eslint-plugin-mocha/pull/417))

### Features

* Add `no-conditional-tests` rule ([#461](https://github.com/lo1tuma/eslint-plugin-mocha/pull/461))
* Add `limit-slow` rule ([#458](https://github.com/lo1tuma/eslint-plugin-mocha/pull/458))
* Add `limit-retries` rule ([#457](https://github.com/lo1tuma/eslint-plugin-mocha/pull/457))
* Add `limit-timeout` rule ([#456](https://github.com/lo1tuma/eslint-plugin-mocha/pull/456))
* Add rule no-done-twice to reject multiple done() calls ([#453](https://github.com/lo1tuma/eslint-plugin-mocha/pull/453))
* Add `no-code-after-done` rule to reject code after done() ([#451](https://github.com/lo1tuma/eslint-plugin-mocha/pull/451))
* Add rule no-async-and-done to forbid async callbacks with done ([#455](https://github.com/lo1tuma/eslint-plugin-mocha/pull/455))
* Add rule for async operations in synchronous tests ([#444](https://github.com/lo1tuma/eslint-plugin-mocha/pull/444))
* Add no-nested-suites rule ([#442](https://github.com/lo1tuma/eslint-plugin-mocha/pull/442))
* Add consistent-structure rule for suite ordering ([#440](https://github.com/lo1tuma/eslint-plugin-mocha/pull/440))
* Support custom hook names ([#422](https://github.com/lo1tuma/eslint-plugin-mocha/pull/422))

### Enhancements

* Add hook-order support to `consistent-structure` ([#462](https://github.com/lo1tuma/eslint-plugin-mocha/pull/462))
* Extend no-pending-tests to catch this.skip() ([#454](https://github.com/lo1tuma/eslint-plugin-mocha/pull/454))
* Extend no-async-in-sync-tests for scheduling APIs ([#452](https://github.com/lo1tuma/eslint-plugin-mocha/pull/452))
* Allow commented skips in no-pending-tests ([#445](https://github.com/lo1tuma/eslint-plugin-mocha/pull/445))
* handle-done-callback: require done callback handling in every branch ([#443](https://github.com/lo1tuma/eslint-plugin-mocha/pull/443))
* Allow done callback property handoff ([#438](https://github.com/lo1tuma/eslint-plugin-mocha/pull/438))
* Handle TypeScript this parameters in done callback rule ([#437](https://github.com/lo1tuma/eslint-plugin-mocha/pull/437))
* Support custom exports wrapper functions ([#423](https://github.com/lo1tuma/eslint-plugin-mocha/pull/423))
* Add suggestions for no-exports ([#421](https://github.com/lo1tuma/eslint-plugin-mocha/pull/421))
* Add suggestions for no-pending-tests ([#419](https://github.com/lo1tuma/eslint-plugin-mocha/pull/419))
* Add allow option to no-setup-in-describe ([#424](https://github.com/lo1tuma/eslint-plugin-mocha/pull/424))
* Add suggestions for no-exclusive-tests ([#418](https://github.com/lo1tuma/eslint-plugin-mocha/pull/418))
* Add an autofix for consistent-interface ([#420](https://github.com/lo1tuma/eslint-plugin-mocha/pull/420))
* Performance improvements ([#414](https://github.com/lo1tuma/eslint-plugin-mocha/pull/414))
* Report imported Mocha interface methods in consistent-interface ([#413](https://github.com/lo1tuma/eslint-plugin-mocha/pull/413))
* Modernize ESLint plugin metadata and rule authoring ([#412](https://github.com/lo1tuma/eslint-plugin-mocha/pull/412))

### Documentation

* Document `mochaPlugin.configs.all` stability expectations ([#459](https://github.com/lo1tuma/eslint-plugin-mocha/pull/459))
* Scope README config examples to test files ([#460](https://github.com/lo1tuma/eslint-plugin-mocha/pull/460))
* Fix no-empty-title docs for suite titles and message option ([#450](https://github.com/lo1tuma/eslint-plugin-mocha/pull/450))
* Document targeted Mocha version ([#436](https://github.com/lo1tuma/eslint-plugin-mocha/pull/436))
* Document supported Mocha interfaces ([#435](https://github.com/lo1tuma/eslint-plugin-mocha/pull/435))
* Overhaul documentation ([#411](https://github.com/lo1tuma/eslint-plugin-mocha/pull/411))

### Dependency Upgrades

* Update Linting-related dependencies ([#533](https://github.com/lo1tuma/eslint-plugin-mocha/pull/533))
* ⬆️ Update @enormora/eslint-config ([#494](https://github.com/lo1tuma/eslint-plugin-mocha/pull/494))
* Update `@enormora/eslint-config-*` packages ([#486](https://github.com/lo1tuma/eslint-plugin-mocha/pull/486))
* Migrate `packtory.config.js` to `@packtory/cli@0.0.26` ([#476](https://github.com/lo1tuma/eslint-plugin-mocha/pull/476))
* Update dependency @eslint-community/eslint-utils to v4.10.1 ([#544](https://github.com/lo1tuma/eslint-plugin-mocha/pull/544))
* Update dependency @eslint-community/eslint-utils to v4.10.0 ([#543](https://github.com/lo1tuma/eslint-plugin-mocha/pull/543))
* Update dependency @typescript-eslint/parser to v8.65.0 ([#537](https://github.com/lo1tuma/eslint-plugin-mocha/pull/537))
* ⬆️ Update dependency eslint-doc-generator from 2.0.2 to 3.6.0 ([#516](https://github.com/lo1tuma/eslint-plugin-mocha/pull/516), [#513](https://github.com/lo1tuma/eslint-plugin-mocha/pull/513))
* ⬆️ Update dependency globals from 15.14.0 to 17.7.0 ([#518](https://github.com/lo1tuma/eslint-plugin-mocha/pull/518), [#484](https://github.com/lo1tuma/eslint-plugin-mocha/pull/484))
* ⬆️ Update dependency @eslint-community/eslint-utils from 4.4.1 to 4.9.1 ([#479](https://github.com/lo1tuma/eslint-plugin-mocha/pull/479))
* ⬆️ Update dependency @typescript-eslint/parser from 8.61.0 to 8.64.0 ([#480](https://github.com/lo1tuma/eslint-plugin-mocha/pull/480))
* ⬆️ Update dependency eslint from 10.4.1 to 10.7.0 ([#495](https://github.com/lo1tuma/eslint-plugin-mocha/pull/495))

### Code Refactoring

* Finish `stryker` follow-up without test-only exports ([#473](https://github.com/lo1tuma/eslint-plugin-mocha/pull/473))
* Integrate `stryker` mutation testing ([#470](https://github.com/lo1tuma/eslint-plugin-mocha/pull/470))
* Add jscpd to lint and deduplicate shared rule plumbing ([#469](https://github.com/lo1tuma/eslint-plugin-mocha/pull/469))
* Add `knip` to `lint` ([#468](https://github.com/lo1tuma/eslint-plugin-mocha/pull/468))
* Move shared title rule logic out of rules directory ([#446](https://github.com/lo1tuma/eslint-plugin-mocha/pull/446))
* Add missing tests to get coverage of 100% ([#416](https://github.com/lo1tuma/eslint-plugin-mocha/pull/416))
* Reuse core prefer-arrow-callback ([#415](https://github.com/lo1tuma/eslint-plugin-mocha/pull/415))

### Build-Related

* Migrate project tasks from npm scripts to just recipes ([#429](https://github.com/lo1tuma/eslint-plugin-mocha/pull/429))
* Use `@enormora/eslint-config-mocha-node-assert` ([#493](https://github.com/lo1tuma/eslint-plugin-mocha/pull/493))

## 11.3.0 (May 18, 2026)

### Bug Fixes

* fix: don't add loops to current layer in consistent-spacing-between-b… ([#408](https://github.com/lo1tuma/eslint-plugin-mocha/pull/408))
* Fix type of the plugin object's `configs` field ([#393](https://github.com/lo1tuma/eslint-plugin-mocha/pull/393))
* Fix handling of suites in no-synchronous-tests ([#401](https://github.com/lo1tuma/eslint-plugin-mocha/pull/401))

### Enhancements

* Fix: disallow extra properties in rule options ([#395](https://github.com/lo1tuma/eslint-plugin-mocha/pull/395))
* Improve exported plugin type ([#400](https://github.com/lo1tuma/eslint-plugin-mocha/pull/400))

### Documentation

* Syntax highlighting for return in no-synchronous-tests-return ([#402](https://github.com/lo1tuma/eslint-plugin-mocha/pull/402))

### Build-Related

* ci: drop node 23, add node 24 ([#397](https://github.com/lo1tuma/eslint-plugin-mocha/pull/397))

## 11.2.0 (October 2, 2025)

### Enhancements

* Improve exported plugin type ([#400](https://github.com/lo1tuma/eslint-plugin-mocha/pull/400))

### Build-Related

* ci: drop node 23, add node 24 ([#397](https://github.com/lo1tuma/eslint-plugin-mocha/pull/397))

## 11.1.0 (May 24, 2025)

### Bug Fixes

* Fix detecting mocha config calls in no-setup-in-describe ([#387](https://github.com/lo1tuma/eslint-plugin-mocha/pull/387))
* Fix consistent-spacing-between-blocks when using timeout() modifier ([#379](https://github.com/lo1tuma/eslint-plugin-mocha/pull/379))

### Enhancements

* Include typescript declaration files in npm package ([#378](https://github.com/lo1tuma/eslint-plugin-mocha/pull/378))

### Documentation

* Fix valid-suite-title options documentation ([#385](https://github.com/lo1tuma/eslint-plugin-mocha/pull/385))

### Code Refactoring

* Add test to verify no-identical-title supports same titles in different suites ([#388](https://github.com/lo1tuma/eslint-plugin-mocha/pull/388))
* Add test-case to verify generated tests work with consistent-spacing-between-blocks ([#386](https://github.com/lo1tuma/eslint-plugin-mocha/pull/386))
* Add regression tests for no-setup-in-describe ([#380](https://github.com/lo1tuma/eslint-plugin-mocha/pull/380))

## 11.0.0 (April 26, 2025)

### Breaking Changes

* Rename *-description rules to *-title ([#369](https://github.com/lo1tuma/eslint-plugin-mocha/pull/369))
* Rename no-async-describe to no-async-suite ([#368](https://github.com/lo1tuma/eslint-plugin-mocha/pull/368))
* Drop support for commonjs in no-exports rule ([#366](https://github.com/lo1tuma/eslint-plugin-mocha/pull/366))
* Implement new resolve algorithm ([#365](https://github.com/lo1tuma/eslint-plugin-mocha/pull/365))
* Switch to ESM ([#362](https://github.com/lo1tuma/eslint-plugin-mocha/pull/362))
* Stop supporting ESLint versions < 9 ([#359](https://github.com/lo1tuma/eslint-plugin-mocha/pull/359))
* Remove support for node v14, v16 and v18 ([#345](https://github.com/lo1tuma/eslint-plugin-mocha/pull/345))

### Features

* Implement new rule consistent-interface ([#367](https://github.com/lo1tuma/eslint-plugin-mocha/pull/367))

### Enhancements

* Add name to flat configs ([#356](https://github.com/lo1tuma/eslint-plugin-mocha/pull/356))

### Dependency Upgrades

* Update dependencies ([#371](https://github.com/lo1tuma/eslint-plugin-mocha/pull/371))
* Update all dependencies ([#360](https://github.com/lo1tuma/eslint-plugin-mocha/pull/360))

### Code Refactoring

* Migrate codebase to typescript ([#372](https://github.com/lo1tuma/eslint-plugin-mocha/pull/372))
* Replace nyc with c8 for collecting coverage information ([#361](https://github.com/lo1tuma/eslint-plugin-mocha/pull/361))
* Use @eslint-community/eslint-utils instead of unmaintained eslint-utils ([#358](https://github.com/lo1tuma/eslint-plugin-mocha/pull/358))
* Use node builtin assert instead of chai ([#357](https://github.com/lo1tuma/eslint-plugin-mocha/pull/357))

### Build-Related

* Use packtory as a release tool ([#374](https://github.com/lo1tuma/eslint-plugin-mocha/pull/374))
* Update CI matrix to use latest node versions ([#370](https://github.com/lo1tuma/eslint-plugin-mocha/pull/370))

## 10.4.0 (March 7, 2024)

### Features

* Add support for eslint flat config format ([#349](https://github.com/lo1tuma/eslint-plugin-mocha/pull/349))

## 10.3.0 (February 16, 2024)

### Features

* Add `consistent-spacing-between-blocks` rule ([#340](https://github.com/lo1tuma/eslint-plugin-mocha/pull/340))

### Documentation

* Add screendriver to contributors ([#339](https://github.com/lo1tuma/eslint-plugin-mocha/pull/339))

## 10.2.0 (September 25, 2023)

### Features

* Support function calls as custom names (to stop false warnings) ([#336](https://github.com/lo1tuma/eslint-plugin-mocha/pull/336))

### Documentation

* Automate docs with eslint-doc-generator ([#330](https://github.com/lo1tuma/eslint-plugin-mocha/pull/330))

### Dependency Upgrades

* Update all dependencies ([#334](https://github.com/lo1tuma/eslint-plugin-mocha/pull/334))

### Build-Related

* Include Node.js v20 in continuous integration pipeline ([#338](https://github.com/lo1tuma/eslint-plugin-mocha/pull/338))
* Introduce "release-it" to make releases more comfortable ([#337](https://github.com/lo1tuma/eslint-plugin-mocha/pull/337))

## 10.1.0 (July 20, 2022)

### Enhancements

* Support this for additionalCustomNames ([#329](https://github.com/lo1tuma/eslint-plugin-mocha/pull/329))

## 10.0.5 (May 27, 2022)

### Bug Fixes

* Support Node 18 + switch from ramda to rambda ([#326](https://github.com/lo1tuma/eslint-plugin-mocha/pull/326))

### Code Refactoring

* Add unit tests to verify the correct reference is analyzed for shadowing ([#328](https://github.com/lo1tuma/eslint-plugin-mocha/pull/328))

## 10.0.4 (April 11, 2022)

### Documentation

* Document recommended error level ([#317](https://github.com/lo1tuma/eslint-plugin-mocha/pull/317))

### Dependency Upgrades

* Bump package versions due to vulnerability issues ([#320](https://github.com/lo1tuma/eslint-plugin-mocha/pull/320))

## 10.0.3 (December 14, 2021)

### Bug Fixes

* Allow dynamic expressions as description argument in no-empty-description ([#316](https://github.com/lo1tuma/eslint-plugin-mocha/pull/316))

## 10.0.2 (December 13, 2021)

### Bug Fixes

* Fix no-empty-description rule to not report on dynamic values ([#315](https://github.com/lo1tuma/eslint-plugin-mocha/pull/315))

### Code Refactoring

* chore: switch yarn command to npm ([#309](https://github.com/lo1tuma/eslint-plugin-mocha/pull/309))

## 10.0.1 (December 8, 2021)

### Bug Fixes

* Add `mocha` prefix to "no-empty-description" rule name in rec config ([#310](https://github.com/lo1tuma/eslint-plugin-mocha/pull/310))

### Build-Related

* chore: use `npm-run-all` to run lint/test scripts ([#308](https://github.com/lo1tuma/eslint-plugin-mocha/pull/308))

## 10.0.0 (December 8, 2021)

### Breaking Changes

* Turn off no-hooks-for-single-case in recommended ([#307](https://github.com/lo1tuma/eslint-plugin-mocha/pull/307))
* Drop support for node v12 ([#299](https://github.com/lo1tuma/eslint-plugin-mocha/pull/299))

### Features

* Add `no-empty-description` rule. closes #302 ([#304](https://github.com/lo1tuma/eslint-plugin-mocha/pull/304))

### Enhancements

* Add rule documentation URLs (and eslint-plugin-eslint-plugin) ([#294](https://github.com/lo1tuma/eslint-plugin-mocha/pull/294))

### Documentation

* Remove unavailable badge from README ([#305](https://github.com/lo1tuma/eslint-plugin-mocha/pull/305))

### Dependency Upgrades

* Update devDependencies ([#301](https://github.com/lo1tuma/eslint-plugin-mocha/pull/301))

### Code Refactoring

* Remove eslint-config-holidaycheck dev dependency ([#300](https://github.com/lo1tuma/eslint-plugin-mocha/pull/300))

### Build-Related

* Add `markdownlint` and fix linting issues ([#306](https://github.com/lo1tuma/eslint-plugin-mocha/pull/306))

## 9.0.0 (May 26, 2021)

### Breaking Changes

* Drop support for node v10 ([#285](https://github.com/lo1tuma/eslint-plugin-mocha/pull/285))

### Bug Fixes

* Fix false positive in no-setup-in-describe ([#293](https://github.com/lo1tuma/eslint-plugin-mocha/pull/293))

### Features

* Add "all" config preset which enables all rules ([#281](https://github.com/lo1tuma/eslint-plugin-mocha/pull/281))

### Enhancements

* Improve no-skipped performance ([#292](https://github.com/lo1tuma/eslint-plugin-mocha/pull/292))
* Improve no-hooks-for-single-case performance ([#291](https://github.com/lo1tuma/eslint-plugin-mocha/pull/291))
* Improve no-nested-tests performance ([#290](https://github.com/lo1tuma/eslint-plugin-mocha/pull/290))
* Improve performance of no-identical-title ([#289](https://github.com/lo1tuma/eslint-plugin-mocha/pull/289))
* Improve no-setup-in-describe performance ([#287](https://github.com/lo1tuma/eslint-plugin-mocha/pull/287))
* Improve no-mocha-arrows performance ([#288](https://github.com/lo1tuma/eslint-plugin-mocha/pull/288))
* Improve performance of no-exports rule ([#286](https://github.com/lo1tuma/eslint-plugin-mocha/pull/286))
* Enable all rules during runtime benchmark ([#282](https://github.com/lo1tuma/eslint-plugin-mocha/pull/282))

### Dependency Upgrades

* Update dependencies ([#284](https://github.com/lo1tuma/eslint-plugin-mocha/pull/284))

### Build-Related

* Add node v16 to CI environments ([#283](https://github.com/lo1tuma/eslint-plugin-mocha/pull/283))

## 8.2.0 (May 25, 2021)

### Enhancements

* Memoize names (increases speed by 10x) ([#280](https://github.com/lo1tuma/eslint-plugin-mocha/pull/280))

### Code Refactoring

* - Avoid passing superfluous argument ([#278](https://github.com/lo1tuma/eslint-plugin-mocha/pull/278))

## 8.1.0 (March 5, 2021)

### Bug Fixes

* Fix prefer-arrow-callback to not fail when using import.meta ([#266](https://github.com/lo1tuma/eslint-plugin-mocha/pull/266))

### Enhancements

* Speed up no-exclusive-tests and no-pending-tests ([#276](https://github.com/lo1tuma/eslint-plugin-mocha/pull/276))
* set env.mocha on recommended config ([#273](https://github.com/lo1tuma/eslint-plugin-mocha/pull/273))
* Add benchmarks for runtime with many files ([#269](https://github.com/lo1tuma/eslint-plugin-mocha/pull/269))

### Documentation

* Remove stray linebreak at top of file ([#272](https://github.com/lo1tuma/eslint-plugin-mocha/pull/272))
* Add recommended tick to `no-exports` ([#271](https://github.com/lo1tuma/eslint-plugin-mocha/pull/271))

### Build-Related

* Improve benchmark test reliability ([#277](https://github.com/lo1tuma/eslint-plugin-mocha/pull/277))

## 8.0.0 (August 6, 2020)

### Breaking Changes

* Consistently use shared settings in all rules ([#262](https://github.com/lo1tuma/eslint-plugin-mocha/pull/262))
* remove autofix from no-skipped-tests rule fix ([#258](https://github.com/lo1tuma/eslint-plugin-mocha/pull/258))

### Features

* New rule no-exports ([#263](https://github.com/lo1tuma/eslint-plugin-mocha/pull/263))

### Enhancements

* New option `ignoreSkipped` for `handle-done-callback` rule ([#260](https://github.com/lo1tuma/eslint-plugin-mocha/pull/260))

### Documentation

* Add meta.docs.description to all rules ([#257](https://github.com/lo1tuma/eslint-plugin-mocha/pull/257))

### Dependency Upgrades

* Update dependencies ([#259](https://github.com/lo1tuma/eslint-plugin-mocha/pull/259))

### Code Refactoring

* Use includes instead of indexOf ([#261](https://github.com/lo1tuma/eslint-plugin-mocha/pull/261))

## 7.0.1 (May 30, 2020)

### Bug Fixes

* Fix no-setup-in-describe to not flag describe.skip() ([#256](https://github.com/lo1tuma/eslint-plugin-mocha/pull/256))
* Fix max-top-level-suites to work with ES modules ([#255](https://github.com/lo1tuma/eslint-plugin-mocha/pull/255))
* Support comments in arrow functions when fixing ([#253](https://github.com/lo1tuma/eslint-plugin-mocha/pull/253))

## 7.0.0 (May 13, 2020)

### Breaking Changes

* Drop support for ESLint &lt; v7 and Node.js &lt; v10 ([#247](https://github.com/lo1tuma/eslint-plugin-mocha/pull/247))

### Enhancements

* Add `meta.type` and missing `fixable: 'code'` ([#245](https://github.com/lo1tuma/eslint-plugin-mocha/pull/245))

### Dependency Upgrades

* Updates of devDependencies ([#246](https://github.com/lo1tuma/eslint-plugin-mocha/pull/246))

## 6.3.0 (February 19, 2020)

### Bug Fixes

* no-hooks-for-single-case: fix false postive in nested suites ([#238](https://github.com/lo1tuma/eslint-plugin-mocha/pull/238))
* Fix max-top-level-suites to ignore generated suites ([#239](https://github.com/lo1tuma/eslint-plugin-mocha/pull/239))
* Check static template strings in valid-test-description and valid-suite-description ([#237](https://github.com/lo1tuma/eslint-plugin-mocha/pull/237))

### Enhancements

* no-hooks: add option to allow certain kind of hooks ([#236](https://github.com/lo1tuma/eslint-plugin-mocha/pull/236))
* Add schemas for options (and remove for files which are using settings) ([#234](https://github.com/lo1tuma/eslint-plugin-mocha/pull/234))
* Add `u` flag in RegExp for `valid-test-description` and `valid-suite-description` ([#232](https://github.com/lo1tuma/eslint-plugin-mocha/pull/232))
* Add `fixable` property to fixable rules (and mention in docs) ([#228](https://github.com/lo1tuma/eslint-plugin-mocha/pull/228))
* add plugin to recommended config ([#226](https://github.com/lo1tuma/eslint-plugin-mocha/pull/226))

### Documentation

* Indicate whether rule is recommended ([#229](https://github.com/lo1tuma/eslint-plugin-mocha/pull/229))
* "Options" heading in doc files (and consistent level 2 heading) ([#233](https://github.com/lo1tuma/eslint-plugin-mocha/pull/233))
* Doc syntax issue ([#231](https://github.com/lo1tuma/eslint-plugin-mocha/pull/231))

### Code Refactoring

* Nondeprecated rule format ([#235](https://github.com/lo1tuma/eslint-plugin-mocha/pull/235))
* Alphabetize rule lists ([#227](https://github.com/lo1tuma/eslint-plugin-mocha/pull/227))

### Build-Related

* - npm: Add package-lock.json ([#230](https://github.com/lo1tuma/eslint-plugin-mocha/pull/230))
* ✉️ Send a webhook to Coveralls when the build completes ([#222](https://github.com/lo1tuma/eslint-plugin-mocha/pull/222))

## 6.2.2 (November 22, 2019)

### Bug Fixes

* Support TDD interface in no-setup-in-describe ([#220](https://github.com/lo1tuma/eslint-plugin-mocha/pull/220))

### Build-Related

* 🚀 Use GitHub Actions instead of Travis ([#221](https://github.com/lo1tuma/eslint-plugin-mocha/pull/221))

## 6.2.1 (October 28, 2019)

### Bug Fixes

* Fix no-setup-in-describe to allow mocha config calls ([#215](https://github.com/lo1tuma/eslint-plugin-mocha/pull/215))
* Relax no-synchronous-tests to allow non literals from concise arrows ([#216](https://github.com/lo1tuma/eslint-plugin-mocha/pull/216))

### Documentation

* Minor documentation tweaks ([#217](https://github.com/lo1tuma/eslint-plugin-mocha/pull/217))

### Dependency Upgrades

* Update devDependencies ([#218](https://github.com/lo1tuma/eslint-plugin-mocha/pull/218))

## 6.2.0 (October 14, 2019)

### Enhancements

* Startup Performance Optimization ([#214](https://github.com/lo1tuma/eslint-plugin-mocha/pull/214))

## 6.1.1 (September 11, 2019)

### Bug Fixes

* Fix no-setup-in-describe to allow Mocha suite config ([#209](https://github.com/lo1tuma/eslint-plugin-mocha/pull/209))

## 6.1.0 (August 22, 2019)

### Enhancements

* Add custom message for valid-suite-description ([#207](https://github.com/lo1tuma/eslint-plugin-mocha/pull/207))
* Add custom message for valid-test-description rule ([#206](https://github.com/lo1tuma/eslint-plugin-mocha/pull/206))

## 6.0.0 (July 17, 2019)

### Breaking Changes

* Revamped recommended ruleset ([#200](https://github.com/lo1tuma/eslint-plugin-mocha/pull/200))
* Drop nodejs 6 support ([#197](https://github.com/lo1tuma/eslint-plugin-mocha/pull/197))

### Bug Fixes

* Fix no-setup-in-describe to correctly detect describe calls ([#196](https://github.com/lo1tuma/eslint-plugin-mocha/pull/196))
* Fix no-setup-in-describe to work with arrow functions ([#195](https://github.com/lo1tuma/eslint-plugin-mocha/pull/195))

### Features

* Implement no-return-from-async rule ([#190](https://github.com/lo1tuma/eslint-plugin-mocha/pull/190))

### Dependency Upgrades

* Update dev dependencies ([#199](https://github.com/lo1tuma/eslint-plugin-mocha/pull/199))

### Build-Related

* Add nodejs to travis build environments ([#198](https://github.com/lo1tuma/eslint-plugin-mocha/pull/198))

## 5.3.0 (February 13, 2019)

### Features

* Implement no-async-describe rule ([#188](https://github.com/lo1tuma/eslint-plugin-mocha/pull/188))

## 5.2.1 (January 8, 2019)

### Bug Fixes

* Remove invalid test-cases and unreachable code from prefer-arrow-callback ([#186](https://github.com/lo1tuma/eslint-plugin-mocha/pull/186))
* Fix invalid syntax in test case ([#182](https://github.com/lo1tuma/eslint-plugin-mocha/pull/182))

### Documentation

* Fixing typo ([#184](https://github.com/lo1tuma/eslint-plugin-mocha/pull/184))
* Replace `warning` with `warn` ([#181](https://github.com/lo1tuma/eslint-plugin-mocha/pull/181))

### Dependency Upgrades

* Update dependencies ([#187](https://github.com/lo1tuma/eslint-plugin-mocha/pull/187))
* Update eslint-plugin-node to the latest version 🚀 ([#173](https://github.com/lo1tuma/eslint-plugin-mocha/pull/173))

## 5.2.0 (August 13, 2018)

### Enhancements

* Prohibit tests in beforeEach etc. hook calls ([#174](https://github.com/lo1tuma/eslint-plugin-mocha/pull/174))

## 5.1.0 (July 6, 2018)

### Bug Fixes

* Issue #166: No setup in describe hooks ([#167](https://github.com/lo1tuma/eslint-plugin-mocha/pull/167))

### Features

* Adds mocha-aware prefer-arrow-callback rule ([#163](https://github.com/lo1tuma/eslint-plugin-mocha/pull/163))

### Dependency Upgrades

* Update eslint-config-holidaycheck to version 0.13.1 ([#170](https://github.com/lo1tuma/eslint-plugin-mocha/pull/170))
* Update eslint to version 5.0.1 ([#169](https://github.com/lo1tuma/eslint-plugin-mocha/pull/169))
* Update nyc to version 12.0.2 ([#168](https://github.com/lo1tuma/eslint-plugin-mocha/pull/168))

### Build-Related

* Add node 10 build environment ([#171](https://github.com/lo1tuma/eslint-plugin-mocha/pull/171))

## 5.0.0 (March 24, 2018)

### Breaking Changes

* Remove support for ESLint versions < 4.0.0 ([#155](https://github.com/lo1tuma/eslint-plugin-mocha/pull/155))
* Remove support for nodejs 4, 5 and 7 ([#154](https://github.com/lo1tuma/eslint-plugin-mocha/pull/154))

### Dependency Upgrades

* Update pr-log to the latest version 🚀 ([#159](https://github.com/lo1tuma/eslint-plugin-mocha/pull/159))
* Update chai to version 4.1.2 ([#151](https://github.com/lo1tuma/eslint-plugin-mocha/pull/151))

### Code Refactoring

* Use new language features ([#156](https://github.com/lo1tuma/eslint-plugin-mocha/pull/156))

### Build-Related

* Use nyc instead of istanbul ([#153](https://github.com/lo1tuma/eslint-plugin-mocha/pull/153))
* Whitelist files instead of using .npmignore ([#152](https://github.com/lo1tuma/eslint-plugin-mocha/pull/152))

## 4.12.1 (March 3, 2018)

### Bug Fixes

* Fix: skip template strings in valid-test-description and valid-suite-description

## 4.12.0 (March 2, 2018)

### Features

* Adds rule "no setup in describe" (#147)

### Dependency Upgrades

* Update coveralls to the latest version 🚀 (#142)
* chore(package): update mocha to version 5.0.1 (#150)
* Update ramda to the latest version 🚀 (#144)

### Bug Fixes

* Fix complexity problems (#149)

## 4.11.0 (June 19, 2017)

### Enhancements

* Added support for async functions in no-synchronous-tests (#138)

## 4.10.1 (June 12, 2017)

### Bug Fixes

* don't drop support for eslint 3.x (#137)

## 4.10.0 (June 12, 2017)

### Build-Related

* Add node 8 to build environments (#135)

### Enhancements

* Support ESLint 4.x (#134)

### Dependency Upgrades

* Update ramda to the latest version 🚀 (#130)
* Update pr-log to version 2.0.0 🚀 (#127)

## 4.9.0 (March 17, 2017)

### Dependency Upgrades

* Update ramda to version 0.23.0 🚀 (#121)

### Enhancements

* Add settings to support additional suite function names (#126)

### Documentation

* Organize alphabetically (#123)

## 4.8.0 (December 23, 2016)

### Enhancements

* Support MemberExpression for additionalTestFunctions (#114)
* Make no-mocha-arrows rule fixable (#112)

### Bug Fixes

* Fix no-mocha-arrow fixer (#118)

### Build-Related

* Add node 7 as travis build environment (#115)

### Documentation

* Fix rule name in CHANGELOG to match actual rule (#111)

## 4.7.0 (October 12, 2016)

### Features

* Add no-nested-tests rule (#109)

## 4.6.0 (October 3, 2016)

### Documentation

* Adds rule name to title for `valid-suite-description` documentation. (#107)
* Adds rule name to title for `valid-test-description` documentation. (#106)

### Features

* Add 'max-top-level-suites' rule (#103) (#105)

## 4.5.1 (August 30, 2016)

### Bug Fixes

* Fix crash in no-identical-title (fixes #98) (#99)

## 4.5.0 (August 29, 2016)

### Features

* Add `no-identical-title` rule (fixes #33) (#97)

## 4.4.0 (August 24, 2016)

### Features

* Add `no-hooks-for-single-case` rule (fixes #44) (#95)
* Add rule `no-return-and-callback` (fixes #88) (#94)
* Add `no-top-level-hooks` rule (fixes #37) (#87)

### Documentation

* Fix title in `no-sibling-hooks` documentation file (#92)

### Dependency Upgrades

* Update ramda to version 0.22.1 🚀 (#93)

### Build-Related

* Add editorconfig file (#91)

## 4.3.0 (August 1, 2016)

### Dependency Upgrades

* Update mocha to version 3.0.0 🚀 (#86)

### Features

* Add rule `no-sibling-hooks` (fixes #82) (#85)
* Add rule `no-hooks` (fixes #39)  (#84)

## 4.2.0 (July 26, 2016)

### Features

* Allow custom test functions (#81)

## 4.1.0 (July 22, 2016)

### Features

* no-mocha-arrows: New rule (#78)

## 4.0.0 (July 4, 2016)

### Features

* feat(rules): add 'valid-suite-description' rule (#74)
* feat(rules): add 'valid-test-description' rule (#68)

### Enhancements

* Add recommended config (#72)

### Dependency Upgrades

* Update eslint to version 3.0.0 🚀 (#70)

### Breaking Changes

* Drop support old node versions (#71)

### Documentation

* Remove fixable from no-exclusive on README (#73)
* [README] Use a more explicit config (#65)
* update to docs to match removed autofix (#64)

## 3.0.0 (June 2, 2016)

### Breaking Changes

* Remove autofix on no-exclusive-tests rule.  (#63)

## 2.2.0 (April 14, 2016)

### Features

* Add rule no-pending-tests (#59)

## 2.1.0 (April 11, 2016)

### Bug Fixes

* Support specify alias (#58)

### Dependency Upgrades

* Update ramda to version 0.21.0 🚀 (#56)
* Update ramda to version 0.20.0 🚀 (#53)

### Features

* Add rule no-skipped-tests (#55)

## 2.0.0 (February 13, 2016)

### Breaking Changes

* Update to eslint 2.0.0 (#49)

## 1.1.0 (November 13, 2015)

### Features

* Implement new rule no-global-tests (#46)

### Enhancements

* Replace lodash with ramda (#45)

## 1.0.0 (September 17, 2015)

### Enhancements

* Implement autofix for no-exclusive-tests (#34)
* Improve detection if done callback is handled (#23)
* Add integration tests (#30)
* Instrumment all sources for coverage (#29)

### Build-Related

* Add node 4 to travis-ci build (#42)

### Dependency Upgrades

* Update devDependencies (#43)
* Update eslint (#31)

### Documentation

* Add NPM Downloads badge (#41)
* Badges in README.md should only show master status (#40)

## 0.5.1 (August 20, 2015)

### Bug Fixes

* add new rule to index.js and change tests to keep that from happening (#28)

## 0.5.0 (August 19, 2015)

### Features

* Add no-synchronous-tests rule (#26)

### Dependency Upgrades

* ESLint 1.x compatibility (#25)
* Update dependencies (#22)


## 0.4.0 (June 26, 2015)

### Enhancements

* add context.only to no-exclusive-tests rule (#21)


## 0.3.0 (June 23, 2015)

### Features

* Add new rule handle-done-callback (#15)

### Build-Related

* Refactor package.json scripts (#17)
* Disable sudo on travis-ci (#10)
* Run travis build on node 0.12 and iojs (#11)
* Ignore log files and .idea folder (#9)
* Add changelog (#8)

### Documentation

* Fix links to mocha website (#16)
* Add install documentation to README (#14)

### Dependency Upgrades

* Update dependencies (#18)
* Update pr-log (#13)
* Update eslint (#12)
* Update dev dependencies (#7)


## 0.2.2 (October 25, 2014)

### Bug Fixes

* Allow all ESLint versions >= 0.8.0

## 0.2.1 (October 18, 2014)

### Build-Related

* Add recommended keywords to package.json

## 0.2.0 (September 20, 2014)

### Enhancements

* Support mochas tdd interface (fixes #4)

### Build-Related

* Allow minor version updates for eslint

### Documentation

* Docs: remove unnecessary backtick

### Dependency Upgrades

* Update devDependencies.


## 0.1.1 (September 6, 2014)

### Build-Related

* Add .npmignore

## 0.1.0 (September 6, 2014)

Initial release
