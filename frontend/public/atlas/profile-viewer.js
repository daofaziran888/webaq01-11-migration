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
