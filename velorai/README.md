# Velorai Desktop

Velorai Desktop is a Windows coding assistant based on [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/da0d9842537f4ce472691d53ad9467eaa5a0b0a8). Open a project, choose a model, review edits and decide which commands the assistant may run. The interface supports English and Russian.

This independent beta integrates with the [Velorai API](https://velorai.lol/). Model requests may incur charges. The desktop client is distributed under the MIT license. The hosted service and its credentials are separate.

## Build on Windows x64

Download the unsigned Windows x64 beta from [Releases](https://github.com/Pondgraredeem/velorai-desktop-oss/releases). Compare the installer hash from `Get-FileHash .\Velorai-Desktop-Setup-x64.exe` with the published SHA256SUMS.txt. Close Velorai before installing. The installer includes the runtime and installs for the current Windows user. Sign in through your browser, select a workspace and review tool permissions. Web search and page reading are available by default for all models. When used, these tools send search queries or URLs through Velorai to DeepSeek. Separately configured plugins and shell commands can still access the network. Versions through alpha.4 require one manual upgrade. Starting with alpha.5 the app fetches the model list at startup, checks GitHub Releases after startup and every four hours, and downloads new Windows releases automatically. Only releases with a verified RSA-PSS manifest are eligible. The app rechecks the installer hash on normal exit. Disable automatic updates from the account menu. Uninstalling keeps your local profile.

### Build from source

Use a fresh checkout with LF line endings, Node.js 24.22.3, npm and Windows x64 with .NET Framework 4. Run these commands in the `velorai` directory. Choose an empty output directory outside the checkout.

```powershell
npm ci --ignore-scripts
npm ci --prefix scripts/browser-mcp --ignore-scripts
npm ci --prefix installer --ignore-scripts
node node_modules/electron/install.js
node --test preferences-test.mjs profile-test.mjs web-tools-test.mjs catalog-test.mjs updates-test.mjs
node build.mjs
node installer/runtime.mjs C:/vlr
C:/vlr/primary-runtime/dependencies/python/python.exe -B installer/package.py C:/vlr
```

The build verifies runtime downloads against the upstream lock and checks the NSIS archive before extraction. It writes the installer and SHA256SUMS.txt to the output directory. The development launcher separately expects an installed DeepSeek Harness runtime.

GitHub Actions tests the installer on a fresh Windows runner. Only a maintainer pushing a release tag matching `velorai-v*` triggers prerelease publication after those checks pass. The publishing job checks the downloaded artifact hash before uploading it.

## Privacy and security

The client sends model requests, relevant project content and tool results to the Velorai service. Web tools may send queries and URLs to external services. Review the [service privacy policy](https://velorai.lol/privacy) before using private code. Keep access keys and local profiles out of bug reports. Report security issues privately through [Velorai support](https://velorai.lol/support).

## Windows update channel

The client uses the public GitHub Releases API for `Pondgraredeem/velorai-desktop-oss`. A release is eligible when its tag matches `velorai-v<desktop-version>` and both `Velorai-Desktop-Setup-x64.exe` and `velorai-win-x64.json` are uploaded. An unsigned manifest, an older or equal version, and any size or SHA-256 mismatch stop installation. A failure to reach GitHub does not block the app. A pending update never forces a restart.

Maintainers increment `desktop-version.txt` independently of the bundled harness version. Publish the exact installer tested by the Windows workflow. On the release signing machine, verify the release asset against the tested artifact and run `./installer/sign-update.ps1 -Directory <verified-artifact-directory>` in PowerShell 7.4 or newer. Attach the generated `velorai-win-x64.json` to that same release last. Never replace a published installer under the same version. The signing key stays outside the repository and CI. Keep a recoverable, protected backup of the signing environment. Changing the pinned key requires an intermediate release authorized by the previous key.

The public key in `update-key.pem` authenticates the update manifest. Windows Authenticode signing is separate.

## Code signing policy

Current Velorai beta builds are unsigned. We are preparing an application to SignPath Foundation. No signing approval or endorsement is claimed. Verify the source and build instructions before running a beta. The [repository owner](https://github.com/Pondgraredeem) maintains this fork, reviews external changes and is responsible for approving future signing requests individually. Only Velorai builds from this repository are intended for signing. See the [Velorai privacy policy](https://velorai.lol/privacy) and the [DeepSeek privacy policy](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html) for the optional web service. The upstream publisher's signature covers its own releases only.

## Attribution

DeepSeek Harness is copyright DeepSeek and its contributors. See [the upstream license](LICENSE-DeepSeek) and [the license for the Velorai changes](LICENSE). Third-party dependencies retain their respective licenses.
