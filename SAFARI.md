# Browse for Safari on macOS

The Safari Web Extension shares Browse's Firefox WebExtension protocol (`/firefox-extension`, reported as
`firefox-webext`). The browser name is Safari. It uses the local relay's existing single-use code exchange and
per-profile token. Safari's website permissions determine where the content scripts run. The relay can drive
agent-created tabs, their eligible pop-ups and tabs you explicitly share.

## Development build

Use full Xcode, Bun, Node.js 24 and Rust 1.99.1 or newer. From the repository root:

```sh
bun install --frozen-lockfile
cargo build --locked --manifest-path rust/Cargo.toml -p browse
bun run build:safari
open dist-safari/DerivedData/Build/Products/Debug/BrowseSafari.app
```

The build regenerates the Xcode project under `dist-safari` and signs the app locally. Changes to the generated
project are overwritten. For a signed build, open `dist-safari/BrowseSafari/BrowseSafari.xcodeproj` and choose
your development team for both targets.

## Pair

1. For the local ad hoc build, enable developer features in Safari → Settings → Advanced, then **Allow unsigned
   extensions** in Developer settings. This applies to other unsigned extensions too. Safari may reset it on quit.
2. In Settings → Extensions enable **OpenCode Browse** in your chosen profile. Allow access only to sites you
   want to test. Reload any existing pages after granting access.
3. Run `./rust/target/debug/browse pair` and enter the one-time code in the extension's toolbar popup.
   Use the branch binary for all commands, including `mcp`. If an older relay is running, restart it with
   `./rust/target/debug/browse restart` when no other agent is working.
4. Run `./rust/target/debug/browse status`. Look for Safari. Use **Share this tab** to lend an existing tab
   and **Stop sharing** to withdraw access. To disconnect permanently use **Unpair**.

For a first test, grant access to `example.com`. Substitute Safari's browser ID from `status` and the tab ID
returned by `navigate`:

```sh
./rust/target/debug/browse navigate https://example.com --browser BROWSER_ID
./rust/target/debug/browse snapshot --tab TAB_ID
```

## Scope and verification

This prototype targets HTTP(S) pages, navigation, DOM snapshots, synthetic clicks and text entry. Sites may
reject synthetic events. Screenshots, network monitoring, arbitrary page evaluation, native dialogs, file
uploads and recording are unavailable. Capturing whichever tab happens to be visible could expose a private tab.

`swift scripts/safari-smoke.swift` runs the packaged content scripts against a local form in a non-persistent
WKWebView with a simulated message sender. `bun test test/safari-extension.test.ts` checks packaging and tab
permissions. `cargo test --manifest-path rust/Cargo.toml -p browse-relay --lib ffext_tests` exercises the
WebSocket handshake. Safari 27 passed a live test of pairing, relay reconnection, navigation, snapshot and tab
closure. Snapshot requests default to 30 seconds on Safari because background messages can take several seconds
each. Use `--timeout` in milliseconds to override this. Tab closure can still time out; check Safari before retrying.
Multiple profiles and live form interaction still need testing.
