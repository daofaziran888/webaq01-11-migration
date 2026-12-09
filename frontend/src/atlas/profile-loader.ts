/**
 * 剖面查看的弹性加载器（连续发布的关键）。
 *
 * 加载顺序：
 *  1. 点击后才动态 import 版本化的剖面脚本 `./profile`（构建产物为带哈希的
 *     profile chunk），用外壳构建时钉住的版本快照渲染——正常发布下零失败。
 *  2. 若旧页打开后发生过发布切换、旧哈希资源被清理导致动态导入 404：
 *     拉取稳定地址的发布清单 `atlas/release-manifest.json`（no-store），
 *     优先尝试清单中仍保留的「钉住旧版本」不可变资源 → 旧页仍完成旧路线（351）；
 *     若旧版本已被清理，则加载清单当前版本 → 完整进入新路线（355）。
 *  3. 清单/静态模块都不可用时，用外壳内置目录与渲染兜底，保证本次查看一定完成，
 *     且三段始终来自同一份原子快照，绝不混版。
 *
 * 每次结果都写入 basis 库并返回带网络轨迹的 ViewOutcome，供页面提示与自动化核对。
 */
import {
  ATLAS_CATALOG,
  CURRENT_RELEASE,
  PINNED_VERSION,
  assertAtomicSnapshot,
  getRelease,
  type AtlasRouteRelease,
} from './route-catalog'
import { saveViewBasis, type AtlasViewBasis, type BasisRenderSource } from './basis-store'

export interface ManifestRelease {
  version: string
  sequence?: number
  ridgeEnd?: number
  routeUrl: string
  profileUrl: string
}

export interface AtlasReleaseManifest {
  routeId: string
  title?: string
  currentVersion: string
  generatedAt?: string
  releases: ManifestRelease[]
}

export interface ViewTrace {
  attempted: string[]
  failed: string[]
  steps: string[]
  recoveredFrom?: string
  recoveredUrl?: string
}

export interface ViewProfileOutcome {
  basis: AtlasViewBasis
  release: AtlasRouteRelease
  source: BasisRenderSource
  trace: ViewTrace
}

interface VersionedProfileModule {
  release?: AtlasRouteRelease
  renderProfile: (container: HTMLElement, release?: AtlasRouteRelease) => void
}

function atlasBaseUrl(): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) || '/'
  return `${base.replace(/\/$/, '')}/atlas`
}

function extractFailedUrl(error: unknown): string | undefined {
  const message = error instanceof Error ? error.message : String(error)
  const match = message.match(/https?:\/\/[^\s)]+|\/[^\s)]*profile[^\s)]*/i)
  return match?.[0]
}

async function fetchManifest(trace: ViewTrace): Promise<AtlasReleaseManifest | null> {
  const url = `${atlasBaseUrl()}/release-manifest.json`
  trace.attempted.push(url)
  try {
    const response = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
    if (!response.ok) {
      trace.failed.push(`${url} (HTTP ${response.status})`)
      return null
    }
    const manifest = (await response.json()) as AtlasReleaseManifest
    if (!manifest || !Array.isArray(manifest.releases) || manifest.releases.length === 0) {
      trace.failed.push(`${url} (manifest 为空)`)
      return null
    }
    trace.steps.push(`已获取发布清单：current=${manifest.currentVersion}`)
    return manifest
  } catch (error) {
    trace.failed.push(`${url} (${error instanceof Error ? error.message : String(error)})`)
    return null
  }
}

async function importVersionedProfile(
  descriptor: ManifestRelease,
  trace: ViewTrace,
): Promise<{ module: VersionedProfileModule; release: AtlasRouteRelease } | null> {
  trace.attempted.push(descriptor.profileUrl)
  try {
    // 运行时 URL 必须原样保留，交给浏览器原生动态 import（Vite 不做代码分割）。
    const module = (await import(/* @vite-ignore */ descriptor.profileUrl)) as VersionedProfileModule
    let release = module.release
    if (!release) {
      trace.attempted.push(descriptor.routeUrl)
      const response = await fetch(descriptor.routeUrl, { cache: 'no-store' })
      if (!response.ok) throw new Error(`route.json HTTP ${response.status}`)
      release = (await response.json()) as AtlasRouteRelease
    }
    assertAtomicSnapshot(release)
    if (typeof module.renderProfile !== 'function') {
      throw new Error('版本化剖面模块缺少 renderProfile')
    }
    trace.steps.push(`已加载版本化剖面脚本 ${descriptor.profileUrl}`)
    return { module, release }
  } catch (error) {
    const failedUrl = extractFailedUrl(error) ?? descriptor.profileUrl
    trace.failed.push(failedUrl)
    trace.steps.push(`版本化剖面加载失败：${failedUrl}`)
    return null
  }
}

/**
 * 清单恢复时选择哪个版本：
 *  - 清单仍保留外壳钉住的旧版本 → 优先恢复旧版（旧页完成旧路线 351）；
 *  - 旧版已被清理 → 用清单当前版本（完整进入新路线 355）；
 *  - 都没有 → null（调用方走内嵌兜底）。
 */
export function selectRecoveryDescriptor(
  manifest: AtlasReleaseManifest,
  pinnedVersion: string,
): { descriptor: ManifestRelease; kind: 'pinned' | 'current' } | null {
  const pinned = manifest.releases.find((item) => item.version === pinnedVersion)
  if (pinned) return { descriptor: pinned, kind: 'pinned' }
  const current =
    manifest.releases.find((item) => item.version === manifest.currentVersion) ??
    manifest.releases[manifest.releases.length - 1]
  return current ? { descriptor: current, kind: 'current' } : null
}

/** 外壳内置的极简渲染兜底（与 profile.ts 同样的行格式与 data 钩子）。 */
function renderEmbedded(container: HTMLElement, release: AtlasRouteRelease): void {
  container.dataset.atlasVersion = release.version
  container.dataset.ridgeEnd = String(release.ridgeEnd)
  const list = document.createElement('ol')
  list.className = 'atlas-profile-list'
  list.dataset.testid = 'profile-list'
  for (const segment of release.segments) {
    const row = document.createElement('li')
    row.className = `atlas-segment atlas-segment-${segment.name}`
    row.dataset.segment = segment.name
    row.dataset.start = String(segment.start)
    row.dataset.finish = String(segment.finish)
    row.dataset.version = release.version
    row.textContent = `${segment.name}：${segment.start} 至 ${segment.finish} ${ATLAS_CATALOG.unit}`
    list.append(row)
  }
  const caption = document.createElement('p')
  caption.className = 'atlas-profile-caption'
  caption.dataset.testid = 'profile-caption'
  caption.textContent = `${release.title}｜版本 ${release.version}｜山脊段终点 ${release.ridgeEnd} 米（内嵌兜底快照）`
  container.replaceChildren(caption, list)
}

export interface ViewProfileOptions {
  /** 外壳打开时钉住的版本；默认取构建期变量或目录当前版本。 */
  pinnedVersion?: string
  /** 渲染容器（#profile）。 */
  container: HTMLElement
  /** 状态回调，用于页面上的“加载中/恢复中”提示。 */
  onStatus?: (status: string) => void
  /** 测试可注入的 basisId（一般留空自动生成）。 */
  basisId?: string
}

export async function viewProfile(options: ViewProfileOptions): Promise<ViewProfileOutcome> {
  const { container, onStatus } = options
  const trace: ViewTrace = { attempted: [], failed: [], steps: [] }
  const pinnedVersion = options.pinnedVersion || PINNED_VERSION || ATLAS_CATALOG.currentVersion
  const pinnedRelease = getRelease(pinnedVersion) ?? CURRENT_RELEASE
  assertAtomicSnapshot(pinnedRelease)

  // —— 第 1 优先：点击时才加载的版本化剖面 chunk（正常路径） ——
  onStatus?.('正在加载沿线剖面脚本…')
  trace.attempted.push('./profile (lazy chunk)')
  try {
    const { renderProfile } = await import('./profile')
    renderProfile(container, pinnedRelease)
    trace.steps.push(`剖面 chunk 直接加载成功，按钉住版本 ${pinnedRelease.version} 渲染`)
    const basis = saveViewBasis({
      release: pinnedRelease,
      renderSource: 'pinned-profile-chunk',
      trace,
      basisId: options.basisId,
    })
    return { basis, release: pinnedRelease, source: 'pinned-profile-chunk', trace }
  } catch (error) {
    trace.failed.push(extractFailedUrl(error) || './profile (lazy chunk)')
    trace.steps.push('剖面 chunk 加载失败，开始按发布清单恢复')
    onStatus?.('旧剖面资源已失效，正在从发布清单恢复…')
  }

  // —— 第 2 优先：发布清单恢复（先找钉住旧版，再退到当前新版） ——
  const manifest = await fetchManifest(trace)
  if (manifest) {
    const selection = selectRecoveryDescriptor(manifest, pinnedRelease.version)
    if (selection) {
      const loaded = await importVersionedProfile(selection.descriptor, trace)
      if (loaded) {
        loaded.module.renderProfile(container, loaded.release)
        trace.recoveredFrom = pinnedRelease.version
        trace.recoveredUrl = selection.descriptor.profileUrl
        if (selection.kind === 'pinned' && loaded.release.version === pinnedRelease.version) {
          trace.steps.push(`按清单中保留的钉住版本 ${loaded.release.version} 完成旧路线查看`)
          const basis = saveViewBasis({
            release: loaded.release,
            renderSource: 'recovered-pinned-release',
            trace,
            basisId: options.basisId,
            recoveredFromVersion: pinnedRelease.version,
          })
          onStatus?.(`已按本页打开时的版本 ${loaded.release.version} 完成查看`)
          return { basis, release: loaded.release, source: 'recovered-pinned-release', trace }
        }
        trace.steps.push(`钉住版本 ${pinnedRelease.version} 已被清理，完整恢复到当前版本 ${loaded.release.version}`)
        const basis = saveViewBasis({
          release: loaded.release,
          renderSource: 'recovered-current-manifest',
          trace,
          basisId: options.basisId,
          recoveredFromVersion: pinnedRelease.version,
        })
        onStatus?.(`旧资源已清理，已恢复到最新版本 ${loaded.release.version}`)
        return { basis, release: loaded.release, source: 'recovered-current-manifest', trace }
      }
      trace.steps.push('清单版本模块仍不可用，使用外壳内嵌快照兜底')
    }
  }

  // —— 第 3 兜底：外壳内置的同版目录 + 渲染，保证本次查看不空白 ——
  renderEmbedded(container, pinnedRelease)
  trace.steps.push(`使用外壳内嵌快照按 ${pinnedRelease.version} 完成渲染`)
  const basis = saveViewBasis({
    release: pinnedRelease,
    renderSource: 'embedded-fallback',
    trace,
    basisId: options.basisId,
  })
  onStatus?.(`已用内置版本 ${pinnedRelease.version} 完成查看`)
  return { basis, release: pinnedRelease, source: 'embedded-fallback', trace }
}
