// 自动生成：请勿手改。来源 src/atlas/route-releases.json（版本 beiling-atlas-v1）。
export const release = {
  "version": "beiling-atlas-v1",
  "sequence": 1,
  "releasedAt": "2026-11-15",
  "title": "北岭步道三段观察路线（初版）",
  "changeNote": "初版剖面：山脊段终点 351 米。",
  "ridgeEnd": 351,
  "segments": [
    {
      "name": "北坡",
      "start": 116,
      "finish": 238
    },
    {
      "name": "山脊",
      "start": 238,
      "finish": 351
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
