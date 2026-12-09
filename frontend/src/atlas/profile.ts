/**
 * 沿线剖面渲染器（剖面脚本）。
 *
 * 该模块只在巡查员点击「查看沿线剖面」时由 desk-main 动态 import，
 * 打开图册但未点击时不会产生任何 profile 脚本请求。
 * 渲染只接受一份完整的版本快照，三段全部来自同一发布版本。
 */
import { formatSegmentLine, type AtlasRouteRelease } from './route-catalog'

export const PROFILE_MODULE_KIND = 'atlas-profile-renderer'

/**
 * 把一份版本快照渲染到容器中。
 * 行文本保持旧图册格式：`山脊：238 至 351 米` / `山脊：238 至 355 米`。
 */
export function renderProfile(container: HTMLElement, release: AtlasRouteRelease): void {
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
    row.textContent = formatSegmentLine(segment)
    list.append(row)
  }

  const caption = document.createElement('p')
  caption.className = 'atlas-profile-caption'
  caption.dataset.testid = 'profile-caption'
  caption.textContent = `${release.title}｜版本 ${release.version}｜山脊段终点 ${release.ridgeEnd} 米（三段同版快照）`

  container.replaceChildren(caption, list)
}
