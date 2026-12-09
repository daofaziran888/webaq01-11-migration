#!/usr/bin/env node
/**
 * 图册连续发布驱动（版本交付流程）。
 *
 * 一次发布 = 用指定的外壳钉住版本做生产构建 + 生成版本化图册资产清单。
 * 典型的“旧页已打开 → 发布 351→355 并清理旧资源”演练：
 *
 *   # 1) 构建旧版部署（外壳钉住 v1 / 山脊 351，只含 v1 资源）
 *   node scripts/atlas-release.mjs --pinned beiling-atlas-v1 \
 *     --out /tmp/atlas-e2e/deploy-v1 --releases beiling-atlas-v1 --current beiling-atlas-v1
 *
 *   # 2) 构建新版部署（外壳默认 v2 / 山脊 355，只含 v2，旧哈希资源自然不存在）
 *   node scripts/atlas-release.mjs --pinned beiling-atlas-v2 \
 *     --out /tmp/atlas-e2e/deploy-v2 --releases beiling-atlas-v2 --current beiling-atlas-v2
 *
 *   # 3) 静态服务把根目录从 deploy-v1 切到 deploy-v2（原子换链/换目录），
 *      原标签页不刷新，点击剖面即可观察 404 → 清单恢复 → 355 的完整链路。
 *
 * 默认（无参数）等价于 npm run build：构建 dist 并生成保留全部历史版本的清单，
 * 当前版本取 catalog.currentVersion（beiling-atlas-v2 / 355）。
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FRONTEND_ROOT = path.resolve(__dirname, '..')

function parseArgs(argv) {
  const args = {
    pinned: null,
    out: path.join(FRONTEND_ROOT, 'dist'),
    releases: null,
    current: null,
    skipSync: false,
  }
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--pinned') args.pinned = argv[++i]
    else if (token === '--out') args.out = path.resolve(argv[++i])
    else if (token === '--releases') args.releases = argv[++i]
    else if (token === '--current') args.current = argv[++i]
    else if (token === '--skip-sync') args.skipSync = true
  }
  return args
}

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: FRONTEND_ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

function main() {
  const args = parseArgs(process.argv)

  // 1) 同步 public/atlas（默认部署与 dev 服务器直接使用）。
  if (!args.skipSync) {
    run(process.execPath, [path.join(__dirname, 'sync-atlas-assets.mjs')])
  }

  // 2) 生产构建（跳过 vue-tsc 的重复校验；CI 中 npm run build 会先做类型检查）。
  const viteArgs = ['node_modules/vite/bin/vite.js', 'build']
  if (args.out !== path.join(FRONTEND_ROOT, 'dist')) {
    viteArgs.push('--outDir', args.out, '--emptyOutDir')
  }
  if (args.pinned) {
    process.env.VITE_ATLAS_PINNED_VERSION = args.pinned
  }
  run(process.execPath, viteArgs, args.pinned ? { VITE_ATLAS_PINNED_VERSION: args.pinned } : {})

  // 3) 为目标部署目录生成（可能裁剪过的）版本化图册资产与清单。
  const syncArgs = [path.join(__dirname, 'sync-atlas-assets.mjs'), '--target', path.join(args.out, 'atlas'), '--clean']
  if (args.releases) syncArgs.push('--releases', args.releases)
  if (args.current) syncArgs.push('--current', args.current)
  run(process.execPath, syncArgs)

  console.log(`[atlas-release] 发布产物就绪：${args.out}`)
  console.log(`[atlas-release] 本地核对：node scripts/serve-dist.mjs ${args.out} 4173`)
}

main()
