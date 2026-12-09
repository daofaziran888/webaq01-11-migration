/**
 * 图册查看依据 → 巡查台账 的回写桥接。
 *
 * 工作台在巡查路径模块完成登记后调用 attachBasisToPatrolEntry：
 * 把本次查看的原子快照深拷贝进 patrol 行的 `atlasBasis` 字段，
 * 并把台账编号回写到图册依据库。快照随记录持久化，目录后续发布
 * （351→355 之类）不会、也不能改写历史登记的当时依据。
 */
import { listRows, saveRows } from '@/data/local-store'
import type { AtlasBasisSnapshot, EntryRow } from '@/data/types'
import { attachRegistrationToBasis, getBasis, toBasisSnapshot } from './basis-store'

/** 把 basisId 对应的查看依据内嵌到指定巡查记录；返回是否成功。 */
export function attachBasisToPatrolEntry(patrolId: number, basisId: string): boolean {
  const basis = getBasis(basisId)
  if (!basis) return false

  const rows = listRows('patrol')
  const index = rows.findIndex((row) => Number(row.id) === patrolId)
  if (index < 0) return false

  const snapshot: AtlasBasisSnapshot = toBasisSnapshot(basis)
  const updated: EntryRow = { ...rows[index], atlasBasis: snapshot }
  const next = [...rows]
  next[index] = updated
  saveRows('patrol', next)

  attachRegistrationToBasis(basisId, {
    patrolId,
    registrationNo: String(updated['登记编号'] ?? ''),
    linkedAt: new Date().toISOString(),
  })
  return true
}

/** 读取一条巡查记录内嵌的图册依据（历史记录可能没有）。 */
export function getPatrolAtlasBasis(row: EntryRow): AtlasBasisSnapshot | null {
  const basis = row.atlasBasis
  if (basis && typeof basis === 'object' && Array.isArray(basis.segments)) {
    return basis as AtlasBasisSnapshot
  }
  return null
}

/** 依据对应的山脊终点米数：优先结构化快照，兜底从「生效版本/附注」文本解析。 */
export function patrolRidgeEnd(row: EntryRow): number | null {
  const basis = getPatrolAtlasBasis(row)
  if (basis && Number.isFinite(basis.ridgeEnd)) return basis.ridgeEnd
  const text = `${String(row['生效版本'] ?? '')} ${String(row['附注'] ?? '')}`
  const match = text.match(/山脊[段]?终点\s*(\d{3})\s*米/)
  return match ? Number(match[1]) : null
}
