/**
 * 现场路线图册的版本目录（单一事实来源）。
 *
 * 每个发布版本都携带一份完整的三段剖面原子快照：一次查看、一条巡查依据
 * 只能引用同一个 version 的快照，绝不能把不同版本的段拼在一起。
 * 目录同时被图册页面、图册恢复加载器、工作台登记桥接与发布脚本使用。
 */
import catalogJson from './route-releases.json'

export interface AtlasSegment {
  name: string
  /** 剖面起点读数（米） */
  start: number
  /** 剖面终点读数（米） */
  finish: number
}

export interface AtlasRouteRelease {
  version: string
  sequence: number
  releasedAt: string
  title: string
  changeNote: string
  /** 山脊段终点高程：351（旧版）/ 355（新版），版本判据。 */
  ridgeEnd: number
  segments: AtlasSegment[]
}

export interface AtlasCatalog {
  routeId: string
  title: string
  unit: string
  currentVersion: string
  releases: AtlasRouteRelease[]
}

export const ATLAS_CATALOG = catalogJson as AtlasCatalog

export const ATLAS_ROUTE_ID = ATLAS_CATALOG.routeId

/** 当前线上发布版本（山脊终点 355 米）。 */
export const CURRENT_RELEASE: AtlasRouteRelease =
  getRelease(ATLAS_CATALOG.currentVersion) ?? ATLAS_CATALOG.releases[ATLAS_CATALOG.releases.length - 1]

/** 图册外壳构建时钉住的版本；可由构建环境变量 VITE_ATLAS_PINNED_VERSION 覆盖，
 *  用于模拟“发布切换前已经打开的旧图册页”。 */
export const PINNED_VERSION: string =
  (import.meta.env?.VITE_ATLAS_PINNED_VERSION as string | undefined) || ATLAS_CATALOG.currentVersion

export function getRelease(version: string | null | undefined): AtlasRouteRelease | undefined {
  if (!version) return undefined
  return ATLAS_CATALOG.releases.find((release) => release.version === version)
}

/** 版本的人类可读标签，必然包含山脊终点米数，便于台账核对。 */
export function versionLabel(release: Pick<AtlasRouteRelease, 'version' | 'sequence' | 'ridgeEnd'>): string {
  return `北岭图册 v${release.sequence}（${release.version}）· 山脊终点 ${release.ridgeEnd} 米`
}

/** 与旧版 desk.js 完全一致的行文本格式：`山脊：238 至 355 米`。 */
export function formatSegmentLine(segment: AtlasSegment, unit = ATLAS_CATALOG.unit): string {
  return `${segment.name}：${segment.start} 至 ${segment.finish} ${unit}`
}

export function segmentsText(release: AtlasRouteRelease): string {
  return release.segments.map((segment) => formatSegmentLine(segment)).join('；')
}

/**
 * 校验一份快照是否自洽、可作为登记依据：
 * 必须恰好三段、段名固定、山脊段终点与版本 ridgeEnd 一致、数值为有限数。
 */
export function assertAtomicSnapshot(release: AtlasRouteRelease): void {
  const expectedNames = ['北坡', '山脊', '东谷']
  if (!release || !release.version) throw new Error('图册版本快照缺少 version')
  if (!Array.isArray(release.segments) || release.segments.length !== 3) {
    throw new Error(`图册版本 ${release.version} 的剖面不是三段`)
  }
  release.segments.forEach((segment, index) => {
    if (segment.name !== expectedNames[index]) {
      throw new Error(`图册版本 ${release.version} 第 ${index + 1} 段名称异常：${segment.name}`)
    }
    if (!Number.isFinite(segment.start) || !Number.isFinite(segment.finish)) {
      throw new Error(`图册版本 ${release.version} 的 ${segment.name} 段读数非法`)
    }
  })
  const ridge = release.segments[1]
  if (ridge.name !== '山脊' || ridge.finish !== release.ridgeEnd) {
    throw new Error(`图册版本 ${release.version} 山脊终点与版本判据不一致`)
  }
}

/** 深拷贝一份快照，保证写入巡查记录后与目录/后续发布彻底脱钩。 */
export function cloneReleaseSnapshot(release: AtlasRouteRelease) {
  return {
    routeId: ATLAS_ROUTE_ID,
    version: release.version,
    versionLabel: versionLabel(release),
    ridgeEnd: release.ridgeEnd,
    segments: release.segments.map((segment) => ({ ...segment })),
  }
}
