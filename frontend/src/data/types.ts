/** 工作台的记录、分页结果与操作回执。 */

/** 图册路线版本中的一个剖面段（三段必须同属一个发布版本）。 */
export interface AtlasSegmentSnapshot {
  name: string
  start: number
  finish: number
}

/** 一次图册查看实际采用的路线依据快照；登记后原样嵌进巡查记录，不随后续发布改写。 */
export interface AtlasBasisSnapshot {
  basisId: string
  routeId: string
  version: string
  versionLabel: string
  ridgeEnd: number
  segments: AtlasSegmentSnapshot[]
  viewedAt: string
  renderSource: string
  recoveredFromVersion?: string
}

export type EntryRow = {
  id: number
  status: string
  pending: boolean
  abnormal: boolean
  [field: string]: string | number | boolean | AtlasBasisSnapshot | undefined
}

export type ModuleMeta = {
  key: string
  name: string
  entity: string
  desc: string
  fields: string[]
  statuses: string[]
  actions: string[]
  actionTargets: Record<string, string>
  hold?: { action: string; source: string; match_field: string; source_status: string; message: string } | null
  metrics: string[]
}

export type PageResult = {
  items: EntryRow[]
  total: number
  page: number
  size: number
}

export type ActionResult = {
  ok: boolean
  message: string
  id?: number
}

export type OverviewResult = {
  cards: { label: string; value: number }[]
  modules: { name: string; created: number; pending: number; abnormal: number }[]
}
