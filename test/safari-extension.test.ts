import { expect, test } from "bun:test"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { stageWebExtension } from "../scripts/package-firefox"
import { createBackgroundController } from "../firefox-ext/src/background"
import { createNetworkManager } from "../firefox-ext/src/network"

test("Safari build uses WebKit helpers and manual local pairing", async () => {
  const dist = await mkdtemp(path.join(tmpdir(), "browse-safari-"))
  try {
    await stageWebExtension(path.resolve(import.meta.dir, ".."), dist, "webkit")
    const read = (file: string) => readFile(path.join(dist, file), "utf8")
    const manifest = JSON.parse(await read("manifest.json"))
    expect(manifest.browser_specific_settings).toBeUndefined()
    expect(manifest.permissions).not.toContain("webRequest")
    expect(await read("helpers-bundle.js")).toContain('browserName: "webkit"')
    for (const page of ["popup.html", "options.html"]) {
      expect(await read(page)).toContain("browse pair")
      expect(await read(page)).not.toContain("firefox --webext")
    }
  } finally {
    await rm(dist, { recursive: true, force: true })
  }
}, 30000)

test("Safari forwards navigation without webRequest and refuses unsupported operations", async () => {
  const g = globalThis as Record<string, unknown>
  const { browser, location } = g
  const event = { addListener() {} }
  let commit!: (details: { tabId: number; frameId: number }) => void
  g.location = { protocol: "safari-web-extension:" }
  g.browser = {
    tabs: { onCreated: event, onRemoved: event, get: async (id: number) => ({ id, url: "https://example.org" }) },
    webNavigation: {
      onCommitted: { addListener(fn: typeof commit) { commit = fn } },
      onBeforeNavigate: event, onCompleted: event, onErrorOccurred: event,
    },
  }
  try {
    const net = createNetworkManager()
    const events: string[] = []
    net.attachListeners((name) => events.push(name))
    const bg = createBackgroundController(net, () => {})
    net.grantTab(7, "lent")
    const attached = await bg.handleRpc("tabs.attach", { tabId: 7, leaseId: "safari" })
    expect(attached).toMatchObject({ networkQuiet: false })
    commit({ tabId: 7, frameId: 0 })
    commit({ tabId: 8, frameId: 0 })
    expect(events).toEqual(["nav.committed"])
    for (const method of ["tabs.screenshot", "tabs.armNetQuiet", "frame.evalMain"]) {
      await expect(bg.handleRpc(method, { tabId: 7 })).rejects.toMatchObject({ code: "unsupported" })
    }
    await expect(bg.handleRpc("tabs.attach", { tabId: 8, leaseId: "other" })).rejects.toMatchObject({ code: "refused" })
  } finally {
    g.browser = browser
    g.location = location
  }
})
