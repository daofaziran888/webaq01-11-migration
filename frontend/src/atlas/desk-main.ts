/**
 * 现场路线图册页控制器（desk.html 的模块入口，Vite 多页应用的第二个入口）。
 *
 * 职责：
 *  - 页面打开时只渲染静态外壳与版本提示，不请求剖面脚本；
 *  - 点击「查看沿线剖面」后经 profile-loader 完成本次查看（含发布切换恢复）；
 *  - 把实际采用的版本快照写入依据库，并把「带依据去登记」链接指向
 *    工作台 /patrol?atlasBasis=<basisId>，保证一次查看对应一条登记依据。
 */
import './desk.css'
import { viewProfile } from './profile-loader'
import { type AtlasViewBasis } from './basis-store'
import { PINNED_VERSION, getRelease, versionLabel } from './route-catalog'

const button = document.querySelector<HTMLButtonElement>('#open')
const profile = document.querySelector<HTMLElement>('#profile')
const statusLine = document.querySelector<HTMLElement>('#atlas-status')
const versionBadge = document.querySelector<HTMLElement>('#atlas-version')
const recoveryNotice = document.querySelector<HTMLElement>('#recovery-notice')
const consistencyNotice = document.querySelector<HTMLElement>('#consistency-notice')
const registerLink = document.querySelector<HTMLAnchorElement>('#to-workbench')
const basisPanel = document.querySelector<HTMLElement>('#basis-panel')
const basisIdText = document.querySelector<HTMLElement>('#basis-id')
const basisVersionText = document.querySelector<HTMLElement>('#basis-version')
const basisSegmentsText = document.querySelector<HTMLElement>('#basis-segments')

if (!button || !profile) {
  throw new Error('图册页面缺少 #open 按钮或 #profile 容器')
}

// 外壳自身钉住的版本（旧页在发布前打开时，这里是旧版本号）。
const pinnedRelease = getRelease(PINNED_VERSION)
if (versionBadge && pinnedRelease) {
  versionBadge.dataset.version = pinnedRelease.version
  versionBadge.title = `本页外壳构建版本：${versionLabel(pinnedRelease)}`
  versionBadge.innerHTML = `<span class="dot"></span>本页版本：${versionLabel(pinnedRelease)}`
}

function setStatus(message: string, isError = false): void {
  if (statusLine) {
    statusLine.textContent = message
    statusLine.classList.toggle('is-error', isError)
  }
}

function renderBasisPanel(basis: AtlasViewBasis): void {
  if (basisIdText) basisIdText.textContent = basis.basisId
  if (basisVersionText) basisVersionText.textContent = basis.versionLabel
  if (basisSegmentsText) {
    basisSegmentsText.textContent = basis.segments
      .map((segment) => `${segment.name} ${segment.start}→${segment.finish} 米`)
      .join('；')
  }
  if (basisPanel) basisPanel.hidden = false
  if (registerLink) {
    const url = `/patrol?atlasBasis=${encodeURIComponent(basis.basisId)}`
    registerLink.href = url
    registerLink.classList.remove('is-disabled')
    registerLink.setAttribute('aria-disabled', 'false')
    registerLink.dataset.basisId = basis.basisId
  }
}

function showOutcome(basis: AtlasViewBasis, source: string): void {
  if (versionBadge) {
    versionBadge.dataset.version = basis.version
    versionBadge.dataset.ridgeEnd = String(basis.ridgeEnd)
    versionBadge.innerHTML = `<span class="dot"></span>本次实际采用：${basis.versionLabel}`
  }
  renderBasisPanel(basis)

  const recoveredToNew = source === 'recovered-current-manifest'
  const recoveredPinned = source === 'recovered-pinned-release'
  if (recoveryNotice) {
    if (recoveredToNew) {
      recoveryNotice.hidden = false
      recoveryNotice.textContent =
        `发布切换恢复：本页打开时的旧剖面资源已被清理，本次查看已完整恢复到最新版本 ` +
        `${basis.version}（山脊终点 ${basis.ridgeEnd} 米）。三段剖面均来自该版本快照，未混版。`
    } else if (recoveredPinned) {
      recoveryNotice.hidden = false
      recoveryNotice.textContent =
        `资源恢复：旧版剖面脚本已失效，但本页打开时版本 ${basis.version} 的不可变资源仍保留，` +
        `本次按旧路线完成查看（山脊终点 ${basis.ridgeEnd} 米），三段均为同一版本。`
    } else {
      recoveryNotice.hidden = true
      recoveryNotice.textContent = ''
    }
  }
  if (consistencyNotice) {
    consistencyNotice.hidden = false
    consistencyNotice.textContent =
      `版本一致性：本次查看的三段剖面与登记依据均绑定版本 ${basis.version}` +
      `（山脊终点 ${basis.ridgeEnd} 米，依据编号 ${basis.basisId}）。`
  }
}

let viewing = false
button.addEventListener('click', async () => {
  if (viewing) return
  viewing = true
  button.disabled = true
  button.textContent = '剖面加载中…'
  if (recoveryNotice) recoveryNotice.hidden = true
  try {
    const outcome = await viewProfile({
      container: profile,
      onStatus: (message) => setStatus(message),
    })
    showOutcome(outcome.basis, outcome.source)
    setStatus(
      `剖面已显示：${outcome.release.version}，山脊段终点 ${outcome.release.ridgeEnd} 米。` +
        '可点击「带着本次路线去登记巡查路径」进入工作台。',
    )
    // 暴露给浏览器自动化/现场调试核对恢复轨迹与最后一次依据。
    ;(window as unknown as Record<string, unknown>).__atlasViewTrace = outcome.trace
    ;(window as unknown as Record<string, unknown>).__atlasLastBasis = outcome.basis
  } catch (error) {
    setStatus(error instanceof Error ? error.message : '剖面查看失败', true)
    if (profile) {
      const empty = document.createElement('p')
      empty.className = 'atlas-profile-empty'
      empty.textContent = '剖面暂时无法显示，请重试；本次不会生成登记依据。'
      profile.replaceChildren(empty)
    }
  } finally {
    viewing = false
    button.disabled = false
    button.textContent = '重新查看沿线剖面'
  }
})

// 登记链接只在「本页本次点击查看成功」后才绑定具体 basisId；
// 不在页面加载时沿用历史依据，避免一次巡查出现两个相互矛盾的依据。
// 供 Playwright 等自动化直接读取当前页面最后一次查看依据。
;(window as unknown as Record<string, unknown>).atlasProfile = {
  lastBasis: () => (window as unknown as { __atlasLastBasis?: AtlasViewBasis }).__atlasLastBasis ?? null,
}
