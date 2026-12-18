import { $ } from "bun"
import path from "node:path"
import { stageWebExtension } from "./package-firefox"

const root = path.resolve(import.meta.dir, "..")
const out = path.join(root, "dist-safari")
const extension = path.join(out, "extension")
await stageWebExtension(root, extension, "webkit")
if (process.argv.includes("--extension-only")) process.exit(0)

await $`xcrun safari-web-extension-packager ${extension} --macos-only --no-open --no-prompt --force --project-location ${out} --app-name BrowseSafari --bundle-identifier co.iest.BrowseSafari`
const project = path.join(out, "BrowseSafari", "BrowseSafari.xcodeproj")
await $`xcodebuild -project ${project} -scheme BrowseSafari -configuration Debug -derivedDataPath ${out}/DerivedData CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO build`
console.log(path.join(out, "DerivedData/Build/Products/Debug/BrowseSafari.app"))
