# Velorai Desktop

Velorai Desktop is a Windows coding assistant based on [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/da0d9842537f4ce472691d53ad9467eaa5a0b0a8). Open a project, choose a model, review edits and decide which commands the assistant may run. The interface supports English and Russian.

This independent beta integrates with the [Velorai API](https://velorai.lol/). Model requests may incur charges. The desktop client is distributed under the MIT license. The hosted service and its credentials are separate.

## Build on Windows x64

Use Node.js 24 and npm. Run these commands in the `velorai` directory of a fresh checkout. The build reads the upstream source in the parent directory and customizes the local dependency installation. Run npm ci again before rebuilding.

```powershell
npm ci
npm ci --prefix scripts/browser-mcp
node --test preferences-test.mjs profile-test.mjs web-tools-test.mjs
node build.mjs
```

The development launcher expects the DeepSeek Harness primary runtime under the current Windows user's local Programs directory. After installing the compatible upstream runtime, open `Velorai Desktop.cmd`. Sign in through the browser and select a workspace. Start with restricted permissions and review commands before granting broader access.

The Windows workflow checks the client build. Packaging a standalone installer also requires staging the runtime and generating the uninstall inventory. The installer sources are included for review.

## Privacy and security

The client sends model requests, relevant project content and tool results to the Velorai service. Web tools may send queries and URLs to external services. Review the [service privacy policy](https://velorai.lol/privacy) before using private code. Keep access keys and local profiles out of bug reports. Report security issues privately through [Velorai support](https://velorai.lol/support).

## Code signing policy

Current Velorai beta builds are unsigned. We are preparing an application to SignPath Foundation. No signing approval or endorsement is claimed. Verify the source and build instructions before running a beta. The upstream publisher's signature covers its own releases only.

## Attribution

DeepSeek Harness is copyright DeepSeek and its contributors. See [the upstream license](LICENSE-DeepSeek) and [the license for the Velorai changes](LICENSE). Third-party dependencies retain their respective licenses.
