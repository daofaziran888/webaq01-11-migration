# 环境监测记录

登记流域监测点位与水质分析数据，管理样品流转与超标报警，生成监测月报。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── desk.html              现场路线图册独立入口（版本化、懒加载剖面）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/atlas/            图册版本目录、弹性剖面加载器、查看依据库与台账回写桥
│   │   ├── route-releases.json   版本目录（v1 山脊终点 351 米 / v2 355 米，单一事实来源）
│   │   ├── route-catalog.ts      版本快照类型、原子性校验与文本格式
│   │   ├── profile.ts            点击后才动态加载的剖面渲染脚本（懒 chunk）
│   │   ├── profile-loader.ts     404 恢复链：懒 chunk → 发布清单 → 钉住旧版/当前新版 → 内嵌兜底
│   │   ├── basis-store.ts        本次查看依据归档（localStorage）与 basisId
│   │   ├── patrol-basis-bridge.ts 把依据快照内嵌进巡查记录并回写登记关联
│   │   └── desk-main.ts / desk.css  图册页控制器与样式
│   ├── public/atlas/          构建时原样发布的版本化静态交付物（清单 + 各版本不可变 profile）
│   ├── scripts/
│   │   ├── sync-atlas-assets.mjs  由版本目录生成 public/atlas 与部署目录资产
│   │   ├── atlas-release.mjs       连续发布驱动：按钉住版本构建 + 生成/裁剪版本资产
│   │   └── serve-dist.mjs          零依赖生产产物静态服务器（SPA 回退，供演练核对）
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，双入口 index.html + desk.html）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 监测站点 | `station` | 监测站点 | 站点编号、所属流域、监测类型 |
| 水质记录 | `water` | 水质记录 | 采样点位、溶解氧值、浊度读数 |
| 噪声监测 | `noise` | 噪声监测 | 监测点位、分贝读数、监测时段 |
| 气体分析 | `air` | 气体分析 | 监测点位、二氧化硫、氮氧化物 |
| 土壤检测 | `soil` | 土壤检测 | 采样编号、有机质、重金属 |
| 巡查路径 | `patrol` | 巡查路径 | 起点编号、终点编号、路径长度 |
| 监测设备 | `device` | 监测设备 | 设备编号、校准日期、下次维护 |
| 分析报告 | `lab` | 分析报告 | 样本编号、检测指标、分析方法 |
| 现场照片 | `photo` | 现场照片 | 拍摄对象、拍摄时段、照片序号 |
| 流量测定 | `flow` | 流量测定 | 断面编号、流速读数、过流面积 |
| 浮游生物 | `plankton` | 浮游生物 | 采样编号、优势种群、密度计数 |
| 底泥记录 | `sediment` | 底泥记录 | 断面编号、泥层厚度、有机质值 |
| 超标报警 | `alert` | 超标报警 | 监测项目、超标倍数、通知对象 |
| 样品流转 | `transfer` | 样品流转 | 样品编号、接收单位、送样日期 |
| 标样核查 | `calibration` | 标样核查 | 标样编号、标样浓度、核查结果 |
| 监测月报 | `monthly` | 监测月报 | 统计月份、流域名称、达标率 |
| 班次交班 | `handover` | 班次交班 | 交班人员、接班人员、待办事项 |
| 数据审核 | `audit` | 数据审核 | 审核编号、审核结论、审核日期 |

## 现场路线图册的版本交付与巡查依据闭环

图册（`/desk.html`，「北岭步道 · 三段观察路线」）已从“根目录裸 `desk.js` + 固定
`profile.js` 动态导入、发版清理旧资源后旧页首次查看即 404 空白”的方式，迁移为
**版本目录 + 不可变版本资产 + 发布清单 + 弹性恢复 + 依据随台账固化**的连续交付流程。

### 版本与三段剖面（351 / 355）

唯一事实来源是 `frontend/src/atlas/route-releases.json`：

| 版本 | 山脊段 | 山脊终点 | 说明 |
| --- | --- | --- | --- |
| `beiling-atlas-v1` | 山脊：238 至 **351** 米 | 351 | 迁移前旧版，三段快照与历史 `desk.js` 完全一致 |
| `beiling-atlas-v2`（当前） | 山脊：238 至 **355** 米 | 355 | 发布更新：山脊终点 351→355 |

每个版本都携带完整的三段原子快照（北坡 / 山脊 / 东谷）。一次查看只引用一个版本，
渲染器对三行统一打 `data-version`，**三段不可能混入不同版本**；页面徽标
（`[data-testid="atlas-version"]`）与恢复提示（`[data-testid="recovery-notice"]`）
会明确写出本次实际采用的版本和山脊米数。

### 懒加载与发布切换恢复

- 打开图册但未点击时，**不会请求剖面脚本**：剖面渲染器 `src/atlas/profile.ts`
  只在点击 `#open` 后经动态 `import('./profile')` 加载（生产产物为带哈希的
  `assets/profile-*.js`，可在网络面板按 `profile` 核对）。
- 点击后的加载链（`src/atlas/profile-loader.ts`）：
  1. 优先加载外壳构建时钉住版本的 profile chunk，成功则按钉住版本渲染；
  2. 若旧页跨越发布切换、旧哈希 chunk 被清理而 404，则以 `no-store` 拉取稳定地址
     `/atlas/release-manifest.json`：清单仍保留钉住的旧版本时，加载
     `/atlas/releases/<旧版本>/profile.js` 让**旧页完成旧路线（351）**；
     旧版本已被裁剪时，加载清单 `currentVersion` 的版本化脚本，**完整恢复到新路线（355）**；
  3. 清单或版本模块都不可用时，用外壳内置目录与渲染兜底，保证本次查看不空白。
- 每次结果都带网络轨迹（`window.__atlasViewTrace`）与最后依据
  （`window.__atlasLastBasis` / `window.atlasProfile.lastBasis()`）。
  事故复现中唯一的失败请求是被清理的旧哈希 chunk，且必定被后续清单/版本脚本恢复，
  「发布切换后未恢复的静态资源请求失败数为 0」。

### 图册 → 工作台登记的依据闭环

- 每次成功查看生成唯一 `basisId`，把该版本三段快照归档到 localStorage
  `enviro-atlas:basis-archive:v1`，当前指针在 `enviro-atlas:current-basis-id:v1`，
  查看流水在 `enviro-atlas:view-log:v1`。
- 图册「带着本次路线去登记巡查路径」链接（`[data-testid="to-workbench"]`）指向
  `/patrol?atlasBasis=<basisId>`；工作台巡查路径模块据此显示依据横幅
  （`[data-testid="atlas-basis-banner"]`），并在登记表单预填
  `生效版本`（含版本号与 351/355）、`附注`（basisId 与三段读数）等。
  从侧边栏直接进 `/patrol` 时则携带本浏览器最近一次查看依据。
- 提交登记后，`attachBasisToPatrolEntry` 把**该次查看的完整快照深拷贝**写入
  巡查记录行的 `atlasBasis` 字段（仍在 `enviro-monitor-desk:entries` 的 `patrol` 中），
  并把巡查记录 id 与登记编号回写到依据库。台账表格新增「图册依据」列
  （`[data-testid="patrol-atlas-basis-<id>"]`，标签如 `beiling-atlas-v2 · 山脊 355 米`）。
- 快照随记录固化，之后的发布（351→355 或更新）只改目录，**不会改写历史登记的当时依据**；
  既有登记号（如 `PATR-0001`、历史 `PATR-HIST-351`）保持兼容，允许同号登记。
  一次登记只绑定链接指定的那一条 basis，不会出现两条相互矛盾的同次依据。

### 发布脚本与切换演练

```bash
cd frontend
npm install            # 依赖已在 node_modules / package-lock 锁定，未新增依赖
npm run build          # prebuild 自动同步 public/atlas；vue-tsc 类型检查 + vite 构建到 dist
npm test               # vitest：原有 67 项跨模块测试 + 11 项图册版本/依据一致性测试

# 生成版本化静态交付物（清单 + 各版本 route.json/profile.js + 稳定渲染器）
npm run sync:atlas

# 演练“旧部署 v1(351) → 新部署 v2(355) 并清理旧资源”的两套产物
node scripts/atlas-release.mjs --pinned beiling-atlas-v1 \
  --out /tmp/atlas-e2e/deploy-v1 --releases beiling-atlas-v1 --current beiling-atlas-v1
node scripts/atlas-release.mjs --pinned beiling-atlas-v2 \
  --out /tmp/atlas-e2e/deploy-v2 --releases beiling-atlas-v2 --current beiling-atlas-v2

# 零依赖静态服务器（带 SPA 回退）；把服务根目录从 deploy-v1 原子换到 deploy-v2，
# 原标签页不刷新，点击“查看沿线剖面”即可观察 404 → 清单恢复 → 355。
node scripts/serve-dist.mjs /tmp/atlas-e2e/deploy-v1 8911
```

也可以直接用 `npm run dev`（Vite，默认 `http://127.0.0.1:5173/desk.html`）或
`npm run preview`（构建产物）核对；`/desk.html` 为独立多页入口，`/patrol` 等
history 路由由 dev/preview/`serve-dist.mjs` 的 SPA 回退承接。

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `enviro-monitor-desk:entries` 这一项，或调用 `resetModule(模块)`。
