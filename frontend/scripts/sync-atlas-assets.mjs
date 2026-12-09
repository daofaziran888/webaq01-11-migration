#!/usr/bin/env node
/**
 * 从唯一事实来源 src/atlas/route-releases.json 生成图册版本化静态交付物：
 *
 *   <target>/release-manifest.json          发布清单（当前版本 + 各版本资源地址）
 *   <target>/profile-viewer.js             稳定路径的通用剖面渲染器（ESM）
 *   <target>/releases/<version>/route.json  每个版本不可变的三段快照
 *   <target>/releases/<version>/profile.js  每个版本自包含的剖面脚本（含快照与渲染器）
 *
 * 默认写入 frontend/public/atlas（Vite 构建时原样拷贝到 dist/atlas）。
 * 发布脚本也可用 --target <deploy>/atlas 直接为某个部署目录生成。
 *
 * 用法：
 *   node scripts/sync-atlas-assets.mjs [--target DIR] [--current VERSION]
 *       [--releases v1,v2] [--clean]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FRONTEND_ROOT = path.resolve(__dirname, '..')
const CATALOG_PATH = path.join(FRONTEND_ROOT, 'src', 'atlas', 'route-releases.json')

function parseArgs(argv) {
  const args = { target: path.join(FRONTEND_ROOT, 'public', 'atlas'), current: null, releases: null, clean: false }
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--target') args.target = path.resolve(argv[++i])
    else if (token === '--current') args.current = argv[++i]
    else if (token === '--releases') args.releases = argv[++i].split(',').map((s) => s.trim()).filter(Boolean)
    else if (token === '--clean') args.clean = true
  }
  return args
}

const RENDERER_SOURCE = `
function renderProfile(container, release) {
  if (!container || !release || !Array.isArray(release.segments)) {
    throw new Error('renderProfile: 缺少有效的版本快照')
  }
  container.dataset.atlasVersion = release.version
  container.dataset.ridgeEnd = String(release.ridgeEnd)
  var list = document.createElement('ol')
  list.className = 'atlas-profile-list'
  list.dataset.testid = 'profile-list'
  release.segments.forEach(function (segment) {
    var row = document.createElement('li')
    row.className = 'atlas-segment atlas-segment-' + segment.name
    row.dataset.segment = segment.name
    row.dataset.start = String(segment.start)
    row.dataset.finish = String(segment.finish)
    row.dataset.version = release.version
    row.textContent = segment.name + '：' + segment.start + ' 至 ' + segment.finish + ' 米'
    list.appendChild(row)
  })
  var caption = document.createElement('p')
  caption.className = 'atlas-profile-caption'
  caption.dataset.testid = 'profile-caption'
  caption.textContent = release.title + '｜版本 ' + release.version + '｜山脊段终点 ' + release.ridgeEnd + ' 米（三段同版快照）'
  container.replaceChildren(caption, list)
}
export { renderProfile }
`

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

function main() {
  const args = parseArgs(process.argv)
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'))

  let releases = catalog.releases
  if (args.releases) {
    const wanted = new Set(args.releases)
    releases = catalog.releases.filter((r) => wanted.has(r.version))
    if (releases.length === 0) throw new Error(`--releases 未匹配任何版本：${args.releases.join(', ')}`)
  }
  const currentVersion =
    args.current && releases.some((r) => r.version === args.current)
      ? args.current
      : releases.some((r) => r.version === catalog.currentVersion)
        ? catalog.currentVersion
        : releases[releases.length - 1].version

  if (args.clean && fs.existsSync(args.target)) {
    fs.rmSync(args.target, { recursive: true, force: true })
  }
  fs.mkdirSync(args.target, { recursive: true })

  // 稳定渲染器（不含数据），供清单恢复链路与外部集成使用。
  fs.writeFileSync(path.join(args.target, 'profile-viewer.js'), RENDERER_SOURCE.trimStart(), 'utf8')

  const manifestReleases = []
  for (const release of releases) {
    const versionDir = path.join(args.target, 'releases', release.version)
    fs.mkdirSync(versionDir, { recursive: true })

    const routeSnapshot = {
      routeId: catalog.routeId,
      title: catalog.title,
      unit: catalog.unit,
      ...release,
    }
    writeJson(path.join(versionDir, 'route.json'), routeSnapshot)

    // 每个版本自包含的剖面脚本：快照与渲染器打包在同一文件，旧版本资源不可变。
    const profileModule = `// 自动生成：请勿手改。来源 src/atlas/route-releases.json（版本 ${release.version}）。
export const release = ${JSON.stringify(release, null, 2)};
${RENDERER_SOURCE}
export function renderVersionProfile(container) {
  renderProfile(container, release);
}
export default { release, renderProfile, renderVersionProfile };
`
    fs.writeFileSync(path.join(versionDir, 'profile.js'), profileModule, 'utf8')

    manifestReleases.push({
      version: release.version,
      sequence: release.sequence,
      releasedAt: release.releasedAt,
      title: release.title,
      ridgeEnd: release.ridgeEnd,
      changeNote: release.changeNote,
      segments: release.segments,
      routeUrl: `/atlas/releases/${release.version}/route.json`,
      profileUrl: `/atlas/releases/${release.version}/profile.js`,
    })
  }

  const manifest = {
    routeId: catalog.routeId,
    title: catalog.title,
    unit: catalog.unit,
    currentVersion,
    generatedAt: new Date().toISOString(),
    releases: manifestReleases,
  }
  writeJson(path.join(args.target, 'release-manifest.json'), manifest)

  console.log(
    `[sync-atlas] ${args.target}: ${releases.map((r) => r.version + '(' + r.ridgeEnd + 'm)').join(', ')} ` +
      `→ current=${currentVersion}`,
  )
}

main()
