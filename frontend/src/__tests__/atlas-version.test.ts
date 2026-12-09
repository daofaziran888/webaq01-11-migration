/**
 * 图册版本交付与巡查登记依据一致性测试。
 * 覆盖：351/355 版本快照原子性、恢复版本选择、依据库、
 * 图册依据回写巡查记录、历史登记不被新发布改写。
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { saveRows, listRows, storageKey } from '@/data/local-store'
import { createEntry } from '@/api/local-service'
import { SEED_ROWS } from '@/data/seed'
import {
  ATLAS_CATALOG,
  CURRENT_RELEASE,
  getRelease,
  assertAtomicSnapshot,
  formatSegmentLine,
  versionLabel,
} from '@/atlas/route-catalog'
import { renderProfile } from '@/atlas/profile'
import { selectRecoveryDescriptor, viewProfile } from '@/atlas/profile-loader'
import { saveViewBasis, getBasis, getCurrentBasis } from '@/atlas/basis-store'
import { attachBasisToPatrolEntry, getPatrolAtlasBasis, patrolRidgeEnd } from '@/atlas/patrol-basis-bridge'
import type { EntryRow } from '@/data/types'

function resetPatrolSeed() {
  for (const [key, rows] of Object.entries(SEED_ROWS)) {
    saveRows(key, rows.map((row) => ({ ...row })))
  }
  window.localStorage.removeItem('enviro-atlas:basis-archive:v1')
  window.localStorage.removeItem('enviro-atlas:current-basis-id:v1')
  window.localStorage.removeItem('enviro-atlas:view-log:v1')
}

describe('图册版本目录：351 → 355 双版本原子快照', () => {
  it('旧版 v1 山脊终点为 351 且三段与历史 desk.js 完全一致', () => {
    const v1 = getRelease('beiling-atlas-v1')!
    expect(v1.ridgeEnd).toBe(351)
    expect(v1.segments).toEqual([
      { name: '北坡', start: 116, finish: 238 },
      { name: '山脊', start: 238, finish: 351 },
      { name: '东谷', start: 351, finish: 127 },
    ])
    assertAtomicSnapshot(v1)
    expect(formatSegmentLine(v1.segments[1])).toBe('山脊：238 至 351 米')
    expect(versionLabel(v1)).toContain('351')
  })

  it('新版 v2 山脊终点改为 355，三段仍是完整同版快照', () => {
    const v2 = CURRENT_RELEASE
    expect(v2.version).toBe('beiling-atlas-v2')
    expect(ATLAS_CATALOG.currentVersion).toBe('beiling-atlas-v2')
    expect(v2.ridgeEnd).toBe(355)
    expect(v2.segments).toHaveLength(3)
    expect(v2.segments[1]).toEqual({ name: '山脊', start: 238, finish: 355 })
    assertAtomicSnapshot(v2)
    expect(formatSegmentLine(v2.segments[1])).toBe('山脊：238 至 355 米')
    expect(versionLabel(v2)).toContain('355')
  })

  it('渲染器输出的三行文本分别来自同一份快照且带版本 data 钩子', () => {
    for (const release of [getRelease('beiling-atlas-v1')!, CURRENT_RELEASE]) {
      const container = document.createElement('section')
      renderProfile(container, release)
      const rows = [...container.querySelectorAll<HTMLLIElement>('li.atlas-segment')]
      expect(rows).toHaveLength(3)
      expect(rows.map((row) => row.dataset.segment)).toEqual(['北坡', '山脊', '东谷'])
      const ridge = rows[1]
      expect(ridge.textContent).toBe(`山脊：238 至 ${release.ridgeEnd} 米`)
      expect(ridge.dataset.version).toBe(release.version)
      expect(container.dataset.ridgeEnd).toBe(String(release.ridgeEnd))
    }
  })
})

describe('发布恢复的版本选择', () => {
  const manifestBoth = {
    routeId: 'beiling-ridge-trail',
    currentVersion: 'beiling-atlas-v2',
    releases: [
      { version: 'beiling-atlas-v1', routeUrl: '/atlas/releases/v1/route.json', profileUrl: '/atlas/releases/v1/profile.js' },
      { version: 'beiling-atlas-v2', routeUrl: '/atlas/releases/v2/route.json', profileUrl: '/atlas/releases/v2/profile.js' },
    ],
  }

  it('清单保留钉住旧版时优先恢复旧路线（351 分支）', () => {
    const choice = selectRecoveryDescriptor(manifestBoth, 'beiling-atlas-v1')
    expect(choice?.kind).toBe('pinned')
    expect(choice?.descriptor.version).toBe('beiling-atlas-v1')
  })

  it('旧版资源被清理后恢复清单当前新版（355 分支）', () => {
    const manifestOnlyV2 = { ...manifestBoth, releases: [manifestBoth.releases[1]] }
    const choice = selectRecoveryDescriptor(manifestOnlyV2, 'beiling-atlas-v1')
    expect(choice?.kind).toBe('current')
    expect(choice?.descriptor.version).toBe('beiling-atlas-v2')
  })

  it('清单为空时返回 null 交给内嵌兜底', () => {
    expect(selectRecoveryDescriptor({ routeId: 'x', currentVersion: 'v9', releases: [] }, 'v1')).toBeNull()
  })
})

describe('查看依据库', () => {
  beforeEach(resetPatrolSeed)

  it('每次查看生成唯一 basisId 并归档、更新当前指针', () => {
    const v1 = getRelease('beiling-atlas-v1')!
    const first = saveViewBasis({ release: v1, renderSource: 'pinned-profile-chunk' })
    const second = saveViewBasis({ release: CURRENT_RELEASE, renderSource: 'recovered-current-manifest' })
    expect(first.basisId).not.toBe(second.basisId)
    expect(getBasis(first.basisId)?.ridgeEnd).toBe(351)
    expect(getCurrentBasis()?.basisId).toBe(second.basisId)
    expect(window.localStorage.getItem('enviro-atlas:view-log:v1')).toContain('beiling-atlas-v1')
  })

  it('依据可回写巡查登记关联', () => {
    const basis = saveViewBasis({ release: CURRENT_RELEASE, renderSource: 'pinned-profile-chunk' })
    const values = {
      起点编号: '北岭步道·起点',
      终点编号: '北岭步道·终点',
      路径长度: '三段剖面',
      登记编号: 'PATR-BL-V2-355',
      负责人: '测试员',
      生效版本: versionLabel(CURRENT_RELEASE),
      附注: '图册依据',
    }
    const result = createEntry('patrol', values)
    expect(result.ok).toBe(true)
    expect(attachBasisToPatrolEntry(result.id!, basis.basisId)).toBe(true)
    const linked = getBasis(basis.basisId)
    expect(linked?.registration?.patrolId).toBe(result.id)
    expect(linked?.registration?.registrationNo).toBe('PATR-BL-V2-355')
  })
})

describe('图册依据回写巡查台账与历史兼容', () => {
  beforeEach(resetPatrolSeed)

  it('登记记录内嵌本次查看的原子快照，版本与 351/355 严格对应', () => {
    const v1Basis = saveViewBasis({ release: getRelease('beiling-atlas-v1')!, renderSource: 'pinned-profile-chunk' })
    const result = createEntry('patrol', {
      起点编号: 'BL-START',
      终点编号: 'BL-END',
      路径长度: '北岭三段',
      登记编号: 'PATR-E2E-V1-351',
      负责人: '巡查员甲',
      生效版本: versionLabel(getRelease('beiling-atlas-v1')!),
      附注: '旧版查看',
    })
    expect(result.ok).toBe(true)
    expect(attachBasisToPatrolEntry(result.id!, v1Basis.basisId)).toBe(true)

    const row = listRows('patrol').find((r) => r.id === result.id)!
    const basis = getPatrolAtlasBasis(row)!
    expect(basis.version).toBe('beiling-atlas-v1')
    expect(basis.ridgeEnd).toBe(351)
    expect(basis.segments[1].finish).toBe(351)
    expect(patrolRidgeEnd(row)).toBe(351)

    // 快照是深拷贝：目录当前已是 v2/355，记录里的旧依据不被改写
    expect(CURRENT_RELEASE.ridgeEnd).toBe(355)
    expect(basis.segments).not.toBe(getRelease('beiling-atlas-v1')!.segments)
    const persisted = JSON.parse(window.localStorage.getItem(storageKey())!)
    const persistedRow = persisted.patrol.find((r: EntryRow) => r.id === result.id)
    expect(persistedRow.atlasBasis.ridgeEnd).toBe(351)
    expect(persistedRow.atlasBasis.version).toBe('beiling-atlas-v1')
  })

  it('历史登记号与历史依据保持原样，新发布的 v2 登记互不覆盖', () => {
    // 预置一条“迁移前”的历史巡查登记，带 v1/351 依据与既有登记号
    const historical: EntryRow = {
      id: 9001,
      status: '已确认',
      pending: false,
      abnormal: false,
      起点编号: 'PATR-OLD-START',
      终点编号: 'PATR-OLD-END',
      路径长度: '历史路线',
      登记编号: 'PATR-HIST-351',
      负责人: '老巡查员',
      生效版本: '北岭图册 v1（beiling-atlas-v1）· 山脊终点 351 米',
      附注: '历史巡查',
      atlasBasis: {
        basisId: 'ATLAS-VIEW-HIST-351',
        routeId: 'beiling-ridge-trail',
        version: 'beiling-atlas-v1',
        versionLabel: '北岭图册 v1（beiling-atlas-v1）· 山脊终点 351 米',
        ridgeEnd: 351,
        segments: [
          { name: '北坡', start: 116, finish: 238 },
          { name: '山脊', start: 238, finish: 351 },
          { name: '东谷', start: 351, finish: 127 },
        ],
        viewedAt: '2026-11-20T08:00:00.000Z',
        renderSource: 'pinned-profile-chunk',
      },
    }
    saveRows('patrol', [...SEED_ROWS.patrol.map((r) => ({ ...r })), historical])

    // 本次按新版 v2/355 查看并登记
    const v2Basis = saveViewBasis({ release: CURRENT_RELEASE, renderSource: 'recovered-current-manifest' })
    const created = createEntry('patrol', {
      起点编号: '北岭步道·起点',
      终点编号: '北岭步道·终点',
      路径长度: '北岭三段（山脊终点355米）',
      登记编号: 'PATR-HIST-351', // 兼容已有登记号格式：允许重复编号
      负责人: '新巡查员',
      生效版本: versionLabel(CURRENT_RELEASE),
      附注: '新版查看',
    })
    expect(created.ok).toBe(true)
    expect(attachBasisToPatrolEntry(created.id!, v2Basis.basisId)).toBe(true)

    const rows = listRows('patrol')
    const hist = rows.find((r) => r['登记编号'] === 'PATR-HIST-351' && r.id === 9001)!
    const fresh = rows.find((r) => r.id === created.id)!

    // 历史记录仍是当时的 351 依据，未被 355 新路线改写
    expect(getPatrolAtlasBasis(hist)?.ridgeEnd).toBe(351)
    expect(getPatrolAtlasBasis(hist)?.basisId).toBe('ATLAS-VIEW-HIST-351')
    expect(hist['生效版本']).toContain('351')
    // 新记录对应本次 355
    expect(getPatrolAtlasBasis(fresh)?.ridgeEnd).toBe(355)
    expect(getPatrolAtlasBasis(fresh)?.version).toBe('beiling-atlas-v2')
    // 三条种子登记保持原样且不带图册依据
    for (const seed of SEED_ROWS.patrol) {
      const row = rows.find((r) => r.id === seed.id)!
      expect(row['登记编号']).toBe(seed['登记编号'])
      expect(getPatrolAtlasBasis(row)).toBeNull()
    }
  })

  it('viewProfile 主路径点击后渲染钉住版本并落盘依据（不空白）', async () => {
    const container = document.createElement('section')
    document.body.appendChild(container)
    const outcome = await viewProfile({ container, pinnedVersion: 'beiling-atlas-v2' })
    expect(outcome.source).toBe('pinned-profile-chunk')
    expect(outcome.release.ridgeEnd).toBe(355)
    expect(container.querySelector('li[data-segment="山脊"]')?.textContent).toBe('山脊：238 至 355 米')
    expect(outcome.basis.basisId).toBeTruthy()
    expect(getBasis(outcome.basis.basisId)?.ridgeEnd).toBe(355)
    container.remove()
  })
})
