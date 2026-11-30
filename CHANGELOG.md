# Changelog

## [0.10.2](https://github.com/tyroneross/NavGator/compare/navgator-v0.10.1...navgator-v0.10.2) (2026-11-30)


### Bug Fixes

* **scan-lock:** honor the acquisition deadline on the gate-recovery path ([305e7c1](https://github.com/tyroneross/NavGator/commit/305e7c180e06e9d86055e97cb58367b8eda7536d))

## [0.10.1](https://github.com/tyroneross/NavGator/compare/navgator-v0.10.0...navgator-v0.10.1) (2026-09-26)


### Features

* **release:** detect a stalled cadence and a registry that never got the release ([85e5b5e](https://github.com/tyroneross/NavGator/commit/85e5b5ef178a055b593ba187661519367c9428ad))


### Bug Fixes

* **coverage:** count Swift type references as internal edges ([62d7430](https://github.com/tyroneross/NavGator/commit/62d743029862caa97c921f79defba533843fd4fa))
* **llm:** detect OpenRouter API calls in Swift and Rust ([ad0149b](https://github.com/tyroneross/NavGator/commit/ad0149b28c269d57b07e22009cfc6ccdb6ac7c98))
* **rules:** do not report a Swift [@main](https://github.com/main) entry point as an orphan ([b97bfe1](https://github.com/tyroneross/NavGator/commit/b97bfe1548a6468928ad4653c20a769c28387b37))
* **rules:** find Swift and Rust entry points and judge their reachability per file ([43285d7](https://github.com/tyroneross/NavGator/commit/43285d73850a72591f148354c7b2892e2e06262a))
* **rust:** a file that declares a type name uses its own declaration ([a8ffc33](https://github.com/tyroneross/NavGator/commit/a8ffc3350545caf4794207a029b30c9709f4c492))
* **rust:** link crate usage to its manifest node and build the module graph file-to-file ([ed3d486](https://github.com/tyroneross/NavGator/commit/ed3d486f10f12c9143c5898d475d5cd16d12b313))
* **rust:** match Cargo nodes by repo-relative manifest path during the scan ([9e3311d](https://github.com/tyroneross/NavGator/commit/9e3311db727b4db16eef06758fbc6836190c3fa6))
* **rust:** record where each struct, enum and trait is used ([e952aaf](https://github.com/tyroneross/NavGator/commit/e952aaf22dfc9b998583c9b61cb5547b66e3a092))
* **rust:** resolve #[path] module declarations ([aedd473](https://github.com/tyroneross/NavGator/commit/aedd473eadb1271ee41e58d8cf82f6419a63eece))
* **rust:** resolve modules declared inside inline modules and types from sibling crates ([9123f17](https://github.com/tyroneross/NavGator/commit/9123f175b15dcaa63646e8388d07bdb3321e227c))
* **scan:** run the Rust code scanner when the Cargo workspace sits below the scan root ([6e62473](https://github.com/tyroneross/NavGator/commit/6e6247316bd4e137d1a6781a19aa9b4fda16c480))
* **swift:** anchor string-key and prompt edges on the file that uses them ([bc73e3d](https://github.com/tyroneross/NavGator/commit/bc73e3de65a17201a5e8fe113eccf3c0b0a7441d))
* **swift:** give Swift files real edges: framework imports, cross-file type references, [@main](https://github.com/main) ([23852d0](https://github.com/tyroneross/NavGator/commit/23852d0952e88195f8678073bcea772024a30d3a))
* **swift:** keep a file that only extends a project type reachable from that type ([0853a26](https://github.com/tyroneross/NavGator/commit/0853a2642b6cc8acccf09e4e4603acf9c4300ead))
* **swift:** resolve a type name declared twice to the nearer declaration ([3dd9ba6](https://github.com/tyroneross/NavGator/commit/3dd9ba6ac3495b8177d118c10c9c22d3e8529588))

## [0.10.0](https://github.com/tyroneross/NavGator/compare/navgator-v0.9.1...navgator-v0.10.0) (2026-09-06)


### ⚠ BREAKING CHANGES

* the NavGator MCP server is no longer registered by default on Claude Code or Codex. Existing automation that calls the MCP tools should move to the equivalent navgator CLI commands (mapping table in README), or reinstall with --with-mcp.

### Features

* **architecture:** commit the architecture index, so a cold agent can find it ([2042b1a](https://github.com/tyroneross/NavGator/commit/2042b1a376be2b3cd953329a19a8e4b7a5b9fc7b))
* **audit:** measure the map against reality, and make Swift/Rust maps real ([c0e36f4](https://github.com/tyroneross/NavGator/commit/c0e36f453e630be7e212397420e1b7044dab4adb))
* **cli,mcp,docs:** wire portfolio, scan-remote, and arch-diff surfaces ([1e30cd0](https://github.com/tyroneross/NavGator/commit/1e30cd0c7d147210e1c6f391b31c6937af10a289))
* **cli:** add `navgator doctor` — registry and gator-memory hygiene ([90e6822](https://github.com/tyroneross/NavGator/commit/90e6822eeeced5bc350f1b8ad5b04d1437a4d3ee))
* **cli:** add navgator explore and review commands ([ad6ecfa](https://github.com/tyroneross/NavGator/commit/ad6ecfa53c47472cb7e3581be694835d3a794c39))
* **cli:** define and enforce an exit-code contract for the agent surface ([5f66775](https://github.com/tyroneross/NavGator/commit/5f66775b357ae079a85d49405cd0bcb201aed512))
* **deep-map:** build the work packets, and reject findings the scan cannot back ([cee6f3b](https://github.com/tyroneross/NavGator/commit/cee6f3bbfb1f902dc36196a93c31c32e9d8e02ae))
* **deep-map:** partition the graph and score which components earn a deep pass ([20229d1](https://github.com/tyroneross/NavGator/commit/20229d1267c61ff005fc580c4180c9ea75064613))
* **deep-map:** wire plan/ingest/report/status, and report what a run cost ([776730a](https://github.com/tyroneross/NavGator/commit/776730aed6f69bbdeca3fb426a8f3c679d25b241))
* demote MCP to opt-in; the navgator CLI is the default agent surface ([6920921](https://github.com/tyroneross/NavGator/commit/69209217e3ee76e8cd2956a1776df5247002b04f))
* **git-aware:** canonical-main and branch-delta snapshot storage (slice 3) ([a89ad97](https://github.com/tyroneross/NavGator/commit/a89ad97555e4c1d4e09b86657bf3cfdc6c7425e0))
* **git-aware:** pre-merge architecture diff (slice 4) ([7b13868](https://github.com/tyroneross/NavGator/commit/7b13868be3930fa9a617a2bc4e9492b83862fbb0))
* **memory:** add gator-memory, the durable narrative store for ~/.navgator ([4d72051](https://github.com/tyroneross/NavGator/commit/4d72051ccfdbdec54b546afe7c7e6722091e363a))
* **memory:** capture registry lifecycle into gator-memory, add mirror + prune ([782a6ab](https://github.com/tyroneross/NavGator/commit/782a6abe02136315f0bb5f0e8be154e4b975cd65))
* **plugin:** route feedback to GitHub Issues, drop the inbox ([00b3b0f](https://github.com/tyroneross/NavGator/commit/00b3b0f7c1e04e6cbaa6019cd9124bd4032358a8))
* **portfolio:** scan a folder of repos and build a cross-repo map ([0c79d73](https://github.com/tyroneross/NavGator/commit/0c79d73e03a03a8c9b7f8817062844ad71e9444a))
* **registry:** journal every read and write, and stop losing concurrent updates ([55b69d0](https://github.com/tyroneross/NavGator/commit/55b69d0fed3d148eac69e4b3cdb38285f538f847))
* **remote:** scan a GitHub repo by URL via shallow clone ([8860732](https://github.com/tyroneross/NavGator/commit/8860732fa5c35a00b22c8c0f3672718181180028))
* **scanner:** map markdown content links ([8f0bd14](https://github.com/tyroneross/NavGator/commit/8f0bd143b08acedebdc00a1495fa4f7ef1c35ec4))
* **scanner:** read Python imports, and say so when a language is unread ([d31e624](https://github.com/tyroneross/NavGator/commit/d31e624b8ee7eae1fabde079652e9cd860c7a5af))
* **web:** add Registry Health panel over the navgator doctor contract ([2d3e3fc](https://github.com/tyroneross/NavGator/commit/2d3e3fc28659371ffc15641533cc8252f4b5b9dc))


### Bug Fixes

* **architecture:** index tracked files only, and report a missing one instead of crashing ([86aca1a](https://github.com/tyroneross/NavGator/commit/86aca1ae803a9b79a6afc13989fdc40caaac8692))
* **ci:** npm retired the quick-audit endpoint, so the audit step failed on 400 ([4384f58](https://github.com/tyroneross/NavGator/commit/4384f58a16bac64f42d8826ea04e9b83c049f007))
* **ci:** pin npm 11 in host-verify too, where npm 10 crashes the install ([5a9ad45](https://github.com/tyroneross/NavGator/commit/5a9ad459488e280c06e2b584c1385809f5e62544))
* **ci:** raise Node floor to 20.19 and align verify-release with versionless manifests ([aa23608](https://github.com/tyroneross/NavGator/commit/aa23608d969d63d9a59d0e812c9fbc381fe983e0))
* **ci:** restore version in Claude plugin manifest for strict host validation ([984ef33](https://github.com/tyroneross/NavGator/commit/984ef330258dc4b7e3cb3229e421c0860da0604e))
* **ci:** restore version in Codex plugin manifest — installer cache path read it as undefined ([f89530b](https://github.com/tyroneross/NavGator/commit/f89530bdbf6640002f3ed04d8aec699dac7c61ad))
* **ci:** stop the audit gate reporting on npm's uptime instead of this repo ([18380b9](https://github.com/tyroneross/NavGator/commit/18380b9bcc2a47225e2facb969aed93d3e3aea5e))
* **ci:** sync verify-release tool list (12 tools); flush child stdout synchronously in scan-lock tests ([31c2369](https://github.com/tyroneross/NavGator/commit/31c23694d8e6d23dca53545405292b6eb8e4164c))
* **cli:** make list and find find the project root, and give the exit-code test teeth ([069941f](https://github.com/tyroneross/NavGator/commit/069941f386a7114c37f8bbfcfb8258bf3a60f3b9))
* **cli:** preserve executable entrypoint ([4ecd338](https://github.com/tyroneross/NavGator/commit/4ecd3386f76afc882c8e006f8a76e4ccf3d84807))
* close review findings across portfolio, trace, remote, coverage, and MCP ([6f0f4d9](https://github.com/tyroneross/NavGator/commit/6f0f4d94ebb11813645e020a33f02f823b17eda2))
* **config:** give sanitizePath a real containment check, and stop having two ([06e24f9](https://github.com/tyroneross/NavGator/commit/06e24f9e50cc300999da9cf8be4fe11b942e921d))
* **dashboard:** bound architecture visualizations ([99ac3f1](https://github.com/tyroneross/NavGator/commit/99ac3f1b4a03e02d8294343f6ad29f97bb727a1a))
* **dashboard:** scope data to active project ([f01ef0c](https://github.com/tyroneross/NavGator/commit/f01ef0c2e167d518c8e4e23a7a07a58a94a8c543))
* **deep-map:** drop a weight that could never fire, and test the score itself ([1c31381](https://github.com/tyroneross/NavGator/commit/1c31381c7ef3c614c386b257700844b7dd965f1f))
* **deep-map:** keep all three tiers in one run, and unbreak the release gate ([cdb77ea](https://github.com/tyroneross/NavGator/commit/cdb77eaf301dda9deacdd6160d25ef6bc430aabd))
* **deep-map:** sanitise what NavGator sends out, not just what it takes back ([9d096b9](https://github.com/tyroneross/NavGator/commit/9d096b9ce0981c4f2e04b339a2ab4f011690c585))
* **deps:** clear npm audit gate — brace-expansion, next 16.2.12, sharp override, declare web glob dep ([00830eb](https://github.com/tyroneross/NavGator/commit/00830eb692cf50fd3a266a5a9eecc3a8cc89ec00))
* **deps:** clear two high-severity advisories in dev dependencies ([3415edb](https://github.com/tyroneross/NavGator/commit/3415edbb175b89eea0b306352c330feb1dd83eed))
* **dist:** ship the fetch-endpoint verifier fix that never reached users ([02e343d](https://github.com/tyroneross/NavGator/commit/02e343dd363baa9839fe2fa02edf7496a119bb77))
* **entry-points:** anchor the Next.js router conventions to an app root ([f4c9356](https://github.com/tyroneross/NavGator/commit/f4c9356ce0ad3350978de410901e71ea4eed6b24))
* **entry-points:** stop treating React hook directories as executables ([251e3f9](https://github.com/tyroneross/NavGator/commit/251e3f9723499e442b51632abe642bb1cf71cc64))
* **gitignore:** keep deep-map runs out of git, from the generator not by hand ([603070e](https://github.com/tyroneross/NavGator/commit/603070e33c54a6b76c819f31d1a865db0820fa43))
* **install:** guard the MCP template writes and give Codex an opt-out ([8d873b7](https://github.com/tyroneross/NavGator/commit/8d873b797d1a4cbef2538e884b34a5c12fb34be8))
* **llm-map:** detect OpenAI chat.completions.create, and derive the receiver from the pattern table ([c76b9d8](https://github.com/tyroneross/NavGator/commit/c76b9d88c7a488d89ed7b614474b0b209934686a))
* **llm-map:** detect optional-chained receivers, and pin the namespace narrowing ([ca33a22](https://github.com/tyroneross/NavGator/commit/ca33a22ce6c6029564c3f0828b9a555c784d62af))
* **mcp:** implement lifecycle contract (L2/L3/L4) in the stdio server ([780f1d9](https://github.com/tyroneross/NavGator/commit/780f1d99b72b23c9f0f9a7f23e69cbcd44248541))
* **memory:** close the independent audit — orphan cleanup, capture CAS, inert config ([b1a47c4](https://github.com/tyroneross/NavGator/commit/b1a47c414d8deb439cf0d281eed044f29b6b1943))
* **plugin:** preserve runtime across refresh failures ([5c1dc90](https://github.com/tyroneross/NavGator/commit/5c1dc9050ae92d7c030fc5cc05dd0ffd8da33daa))
* **plugin:** refresh Codex installs safely ([5f85c16](https://github.com/tyroneross/NavGator/commit/5f85c1699fcf6d99d1727846bcbbde8781de68ca))
* **plugin:** restore runtime on explicit install failure ([4be14d6](https://github.com/tyroneross/NavGator/commit/4be14d6f754fa541b639ccaacdba7b93df952985))
* **plugin:** unpin the Claude manifest version so /plugin update ships again ([7b0e0b4](https://github.com/tyroneross/NavGator/commit/7b0e0b419b62d5d0560a690f018acfe73ded688e))
* **portfolio:** share the remote-origin filter between the CLI and MCP ([b3c325d](https://github.com/tyroneross/NavGator/commit/b3c325d6c68bacc03dd7e2f56683c8d8e016c41a))
* **prisma:** ignore comments while parsing models ([8750cae](https://github.com/tyroneross/NavGator/commit/8750caeb2e2551916c23ff36e64228d4995daf80))
* **prisma:** mask comments from model bodies ([469b7b4](https://github.com/tyroneross/NavGator/commit/469b7b4223f71e5191c0259393aea2d8d4eec748))
* read last-release-sha by putting it where release-please looks ([9758ae0](https://github.com/tyroneross/NavGator/commit/9758ae0b857c14652425a1e27c906201a581375a))
* **release:** omit plugin version, and stop deriving the Codex cache path from one ([3723d05](https://github.com/tyroneross/NavGator/commit/3723d05f786447ca61fead8f02bd6364d2c59c3d))
* **release:** preserve concurrent install guard ([e31c32f](https://github.com/tyroneross/NavGator/commit/e31c32f214a44f71346d06d3092dc146bff39212))
* **release:** unblock verify:release on the reduced command surface ([baaae20](https://github.com/tyroneross/NavGator/commit/baaae200f26637c319ac1eafe7984c15cc5afbf9))
* **release:** validate packaged dashboard runtime ([82611bc](https://github.com/tyroneross/NavGator/commit/82611bcef7cbbaaeaa2ad66cb4f8c72f55f4d4f2))
* **release:** verify complete plugin runtime ([d932e76](https://github.com/tyroneross/NavGator/commit/d932e7647d1f194fa1b4e89b9c16f9ca0d263c17))
* **resolve,trace:** alias-aware resolution and FILE: owner resolution ([592df66](https://github.com/tyroneross/NavGator/commit/592df667983927bbe9626b0dcbddf4ab232b4c0f))
* **review:** close architecture accuracy gaps ([c559114](https://github.com/tyroneross/NavGator/commit/c5591148aaf51a06013f7f20006530fe27e2f1fd))
* **router:** point /navgator:gator at surviving commands and skills ([bdcd870](https://github.com/tyroneross/NavGator/commit/bdcd870e4f593ea41a650de21c28f3e4c05d0fcf))
* **rules:** evaluate live runtime architecture ([71acc1f](https://github.com/tyroneross/NavGator/commit/71acc1f9258492a6cebce0be376adf25517a9fe0))
* **rules:** find the package's real entry points before calling code dead ([6c6d601](https://github.com/tyroneross/NavGator/commit/6c6d601a068bf4a183de103b489ec0086aec067b))
* **rules:** floor the degeneracy percentages instead of rounding them ([a74e52e](https://github.com/tyroneross/NavGator/commit/a74e52ecb335d7ca69728641060d29a83eba80b0))
* **rules:** make a degraded root set visible, and fix a test that could not fail ([ea683a9](https://github.com/tyroneross/NavGator/commit/ea683a9339451f67147d2fd04c81548d9d009f3f))
* **rules:** pass the project root on every surface that already knows it ([0180feb](https://github.com/tyroneross/NavGator/commit/0180feb86883e2a6d38db9f983cf799129a1d8d9))
* **scan-lock:** classify an acquisition-gate timeout as contention, not an operational fault ([765c027](https://github.com/tyroneross/NavGator/commit/765c027291942ab15994803be722c76105a4125a))
* **scan-lock:** refuse a lock that cannot prove it owns its PID (SEC-011) ([34b4e85](https://github.com/tyroneross/NavGator/commit/34b4e85eb1213e32dce623af7cd406f4c456b89d))
* **scanner:** build the Phase 5 diff snapshot from the scan's own records, not storage ([e6034d5](https://github.com/tyroneross/NavGator/commit/e6034d5930327477e810748de08a0b4a330848d8))
* **scanner:** correct the degradation rationale and cover CODEX=1 ([b73a367](https://github.com/tyroneross/NavGator/commit/b73a3673fac6cd52fe4b8f88190e8451ac419cc4))
* **scanner:** discover nested Swift stacks ([7a30d5f](https://github.com/tyroneross/NavGator/commit/7a30d5f79ef96a15fa93e5e8ef882c5fd3469cc3))
* **scanner:** exclude generated and fixture architecture ([4d71b1c](https://github.com/tyroneross/NavGator/commit/4d71b1c1c310582f7704e09e703040d231b9c9b4))
* **scanner:** gate sandbox degradation on the restriction each capability needs ([acb7eb4](https://github.com/tyroneross/NavGator/commit/acb7eb4ba871e80b92117c06931cdc430b9d00c2))
* **scanner:** preserve duplicate document paths ([2f1d270](https://github.com/tyroneross/NavGator/commit/2f1d270f0c97e63437eaf1cc8c26e797798a7e6d))
* **scanner:** resolve content identities before paths ([e031e3f](https://github.com/tyroneross/NavGator/commit/e031e3f3be779b9a15c8080a5acdb5f1c37f0d7f))
* **scanners:** actually defeat the import ReDoS, which the length cap did not ([804d3a4](https://github.com/tyroneross/NavGator/commit/804d3a4f16feda8ca2f7c1d4e8f7b733d068f457))
* **scanners:** bound untrusted scan input, which could hang a scan for minutes ([510ece0](https://github.com/tyroneross/NavGator/commit/510ece0f718a8ff5bebde6bd781dba072ff1423e))
* **security:** close five review findings, and stop verify:release polluting ([7cfc102](https://github.com/tyroneross/NavGator/commit/7cfc10250e383b4323e3e0bad774c5926b0e9229))
* **security:** gate the dashboard on a per-launch capability token (SEC-001) ([f0ce57b](https://github.com/tyroneross/NavGator/commit/f0ce57b02837846a5ad22c08beb7140b0238c5e2))
* **security:** stop leaking the dashboard token through its own carriers ([fe4cd03](https://github.com/tyroneross/NavGator/commit/fe4cd03f33cdbcf2d3121e25af71834a37a300bb))
* **security:** validate the caller-supplied path on every dashboard route (SEC-007) ([48e653e](https://github.com/tyroneross/NavGator/commit/48e653e262719a356da00a9345b6706505c36c72))
* **skills:** front-load trigger and boundary in skill descriptions ([e21144e](https://github.com/tyroneross/NavGator/commit/e21144e352784af921dc4ac33da5e3b76dbe43cc))
* **storage,mcp,remote,trace:** close four defects a second audit measured ([218cec0](https://github.com/tyroneross/NavGator/commit/218cec01e3480a407991836061ddcbadd1cac6e2))
* **storage:** scope stable ids to owning manifests ([5894bce](https://github.com/tyroneross/NavGator/commit/5894bce24906c6895012a44e0ca06440e5f27bd2))
* **swift-scanner:** detect Apple FoundationModels use cases and fix orphan connection ids ([3877e40](https://github.com/tyroneross/NavGator/commit/3877e407b4a7f017e6cd7f4f31f2f362d4c2fc9f))
* **test:** give the 40-process fanout test CI headroom — 90s timeout, 10ms barrier poll ([f4b9ff0](https://github.com/tyroneross/NavGator/commit/f4b9ff062939d7f009a6e20ea8e24bfd030b9147))
* **test:** make journal real-home isolation assertion attribution-based, not snapshot-based ([080a9b3](https://github.com/tyroneross/NavGator/commit/080a9b3dd0e149c9578aaed4c0f4120b373970dc))
* **test:** report fanout results through files, not a shared pipe ([1095853](https://github.com/tyroneross/NavGator/commit/1095853485bd65d71938c54283df0b92e3aef3b8))
* **test:** skip the dist-freshness mtime check in CI, where mtime means nothing ([9317fb5](https://github.com/tyroneross/NavGator/commit/9317fb543f1571a724415d8aa5eb9a6965d7cd26))
* **test:** stop the suite writing to the developer's real ~/.navgator ([35dfb99](https://github.com/tyroneross/NavGator/commit/35dfb9974017ad12af62820fdd7fa2c2b3ea097d))
* **trace,registry,mcp:** close the three residuals a fix-critique found ([0cc7d77](https://github.com/tyroneross/NavGator/commit/0cc7d77665f39c6cf4fba94ff7913fb5e8dc8406))
* **verify:** scope the Codex skill assertion to skills NavGator actually ships ([ab767cc](https://github.com/tyroneross/NavGator/commit/ab767cc66b5d458d0fde6a180ad967a65b7e4354))
* **web,mcp,tests:** close independent-audit findings f1/f2 and the cold-run flake window ([0b59c7e](https://github.com/tyroneross/NavGator/commit/0b59c7e97e291249481e3df0e44746484525e42d))
* **web:** patch the high-severity browserslist advisory in the lockfile ([d4586ce](https://github.com/tyroneross/NavGator/commit/d4586ce063b06335ba31e38d8358906aabea7afc))
* **web:** port coverage API to consolidated .navgator storage ([4da3050](https://github.com/tyroneross/NavGator/commit/4da305044694917a2f6bfa5ed9fcf5f4202e747d))
* **web:** sanitize worktree runtime paths ([53bce7d](https://github.com/tyroneross/NavGator/commit/53bce7daf9fc337560a01ae9e94608bed43b0c72))
* **web:** update vulnerable nanoid lock ([01c90ca](https://github.com/tyroneross/NavGator/commit/01c90cae96d50ed5d5370ca6496b723fa51a51f7))


### Reverts

* restore npmjs registry-url (needed for OIDC exchange); E404 is a binding issue ([65d9990](https://github.com/tyroneross/NavGator/commit/65d9990127053a17631c4f035275757c86609fa9))
