/**
 * 图册「本次实际查看路线」依据库。
 *
 * 图册页（desk.html，独立入口）与工作台（index.html 的 Vue 应用）同源部署，
 * 通过 localStorage 交换一次查看的原子快照：
 *  - 每次点击查看生成唯一 basisId，并把完整三段快照归档（append-only）；
 *  - 图册「去工作台登记」链接携带 basisId，工作台只绑定这一条依据；
 *  - 巡查记录创建后把快照原样内嵌（见 patrol-basis-bridge），之后任何发布
 *    都不会改写历史登记的当时依据。
 */
import type { AtlasBasisSnapshot } from '@/data/types'
import type { AtlasRouteRelease } from './route-catalog'
import { cloneReleaseSnapshot } from './route-catalog'

export const BASIS_ARCHIVE_KEY = 'enviro-atlas:basis-archive:v1'
export const CURRENT_BASIS_ID_KEY = 'enviro-atlas:current-basis-id:v1'
export const ATLAS_VIEW_LOG_KEY = 'enviro-atlas:view-log:v1'

export type BasisRenderSource =
  | 'pinned-profile-chunk' // 旧外壳钉住的版本化剖面脚本一次加载成功
  | 'recovered-pinned-release' // 旧哈希脚本失效，但不可变旧版本资源仍在，按打开时的旧版完成查看
  | 'recovered-current-manifest' // 旧资源已清理，经发布清单恢复到当前新版本
  | 'stable-profile-viewer' // 稳定路径的剖面查看器
  | 'embedded-fallback' // 所有外部脚本失败后，外壳内嵌渲染兜底

export interface AtlasViewBasis extends AtlasBasisSnapshot {
  /** 本次查看的恢复轨迹，便于核对“失败是否已恢复”。 */
  trace?: {
    attempted: string[]
    failed: string[]
    recoveredFrom?: string
    recoveredUrl?: string
  }
  registration?: {
    patrolId: number
    registrationNo: string
    linkedAt: string
  } | null
}

export interface ViewLogEntry {
  basisId: string
  version: string
  ridgeEnd: number
  viewedAt: string
  renderSource: BasisRenderSource
}

function storage(): Storage | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  return window.localStorage
}

function readArchive(): Record<string, AtlasViewBasis> {
  const store = storage()
  if (!store) return {}
  const raw = store.getItem(BASIS_ARCHIVE_KEY)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as Record<string, AtlasViewBasis>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeArchive(archive: Record<string, AtlasViewBasis>): void {
  storage()?.setItem(BASIS_ARCHIVE_KEY, JSON.stringify(archive))
}

export function createBasisId(now: Date = new Date()): string {
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(
    now.getSeconds(),
  ).padStart(2, '0')}`
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `ATLAS-VIEW-${stamp}-${rand}`
}

/** 一次完整查看完成后落盘依据（同一 basisId 重复写入按更新处理）。 */
export function saveViewBasis(input: {
  release: AtlasRouteRelease
  renderSource: BasisRenderSource
  trace?: AtlasViewBasis['trace']
  viewedAt?: string
  basisId?: string
  recoveredFromVersion?: string
}): AtlasViewBasis {
  const viewedAt = input.viewedAt ?? new Date().toISOString()
  const basisId = input.basisId ?? createBasisId()
  const snapshot = cloneReleaseSnapshot(input.release)
  const basis: AtlasViewBasis = {
    basisId,
    ...snapshot,
    viewedAt,
    renderSource: input.renderSource,
    recoveredFromVersion: input.recoveredFromVersion,
    trace: input.trace,
    registration: null,
  }
  const archive = readArchive()
  archive[basisId] = basis
  writeArchive(archive)
  storage()?.setItem(CURRENT_BASIS_ID_KEY, basisId)

  const logRaw = storage()?.getItem(ATLAS_VIEW_LOG_KEY)
  let log: ViewLogEntry[] = []
  if (logRaw) {
    try {
      log = JSON.parse(logRaw) as ViewLogEntry[]
    } catch {
      log = []
    }
  }
  log.push({
    basisId,
    version: basis.version,
    ridgeEnd: basis.ridgeEnd,
    viewedAt,
    renderSource: input.renderSource,
  })
  storage()?.setItem(ATLAS_VIEW_LOG_KEY, JSON.stringify(log.slice(-100)))
  return basis
}

export function getBasis(basisId: string | null | undefined): AtlasViewBasis | null {
  if (!basisId) return null
  return readArchive()[basisId] ?? null
}

export function getCurrentBasis(): AtlasViewBasis | null {
  const store = storage()
  if (!store) return null
  return getBasis(store.getItem(CURRENT_BASIS_ID_KEY))
}

export function listBases(): AtlasViewBasis[] {
  return Object.values(readArchive()).sort((a, b) => (a.viewedAt < b.viewedAt ? 1 : -1))
}

/** 巡查记录创建后回写登记关联，让图册侧也能看到本次依据已落到哪条台账。 */
export function attachRegistrationToBasis(
  basisId: string,
  registration: NonNullable<AtlasViewBasis['registration']>,
): AtlasViewBasis | null {
  const archive = readArchive()
  const basis = archive[basisId]
  if (!basis) return null
  basis.registration = registration
  archive[basisId] = basis
  writeArchive(archive)
  return basis
}

/** 供工作台/测试读取的纯快照（去掉运行期 trace 等）。 */
export function toBasisSnapshot(basis: AtlasViewBasis): AtlasBasisSnapshot {
  return {
    basisId: basis.basisId,
    routeId: basis.routeId,
    version: basis.version,
    versionLabel: basis.versionLabel,
    ridgeEnd: basis.ridgeEnd,
    segments: basis.segments.map((segment) => ({ ...segment })),
    viewedAt: basis.viewedAt,
    renderSource: basis.renderSource,
    recoveredFromVersion: basis.recoveredFromVersion,
  }
}
