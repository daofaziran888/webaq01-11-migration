// 自动生成：请勿手改。来源 src/atlas/route-releases.json（版本 beiling-atlas-v2）。
export const release = {
  "version": "beiling-atlas-v2",
  "sequence": 2,
  "releasedAt": "2026-12-09",
  "title": "北岭步道三段观察路线（山脊段测量更新）",
  "changeNote": "发布更新：山脊段终点由 351 米修正为 355 米；其余剖面段沿用同版快照，三段不混版。",
  "ridgeEnd": 355,
  "segments": [
    {
      "name": "北坡",
      "start": 116,
      "finish": 238
    },
    {
      "name": "山脊",
      "start": 238,
      "finish": 355
    },
    {
      "name": "东谷",
      "start": 351,
      "finish": 127
    }
  ]
};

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

export function renderVersionProfile(container) {
  renderProfile(container, release);
}
export default { release, renderProfile, renderVersionProfile };
