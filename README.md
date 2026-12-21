# QuizSync

一个**纯静态、离线优先、零后端服务器**的网页刷题平台，内置 **Gitee 码云 / GitLab（含极狐GitLab）私有仓库低频多端进度同步**。只需替换 `public/data/` 下的 4 个 JSON 文件，即可用于期末机考、考研政治/专业课、考证等任意题库。

- **零外部 CDN / 零 Google Fonts**：系统字体栈，国内手机与电脑加载极快。
- **不包含任何校内真题或私有数据**：仓库自带 6 道原创示例题开箱演示。

## 核心特性

- **刷题练习**
  - 按来源 / 章节 / 题型 / 状态（未做 / 错题 / 收藏 / 高频 / 待核对）自由筛选，并配有常驻 **「高频」** 快捷按钮。
  - **选项乱序**（自动重映射正确答案字母，遇到“以上都是”等相对引用选项自动保持原序）与题目乱序。
  - **严格多选计分**（少选/多选均判 0 分，贴合机考规则）。
  - **自动续刷**：跨页面切换、刷新或跨设备同步后打开「刷题练习」，按 `questionId` 自动定位到最近刷到的题目（兼容题序/选项乱序与各专项独立游标），并提供「首道未做」与「回第 1 题」快捷跳转。
  - **选错自动显示并平滑滚动到解析卡片** + 工具栏 **「答对跳过」** 开关 + 背题模式 + PC 机考快捷键（`A–E` / `1–5`、`Enter` / `Space`、`←` / `→`、`F` 收藏、`M` 标记待核对）。
- **模拟机考**
  - 支持自定义随机组卷或预设真题/模拟套卷；倒计时、答题卡、标记跳过、交卷自动判分。
  - 交卷后显示每题完整解析与精确出处，支持「展开全部题解析」与错题一键重练。
- **精确试卷出处与高频统计**
  - 基于 `papers.json` 自动还原每道题出现在哪些卷子第几题，并在刷题题头、解析区、模考结果和错题本中清晰展示。
- **主观题背诵卡片 & 考前速记**
  - 简答 / 材料分析 / 辨析 / 论述题支持展开参考答案与自评掌握度（已掌握 / 模糊 / 待背诵），同步到云端。
  - 速记页支持分组卡片、对照表、时间线、应试技巧与可搜索的分章大纲。
- **离线优先 + 低频智能多端同步**
  - 所有操作毫秒级写入本地 `localStorage`，断网可用。
  - 同步支持 **Gitee API v5**（默认，个人私有仓长期免费、国内直连快）与 **GitLab API v4**（`gitlab.com` / `jihulab.com` / 自建）。
  - 默认 **「均衡省流」**：每累计 **10 题** 或静置 **60 秒** 才自动同步一次（另有低频极省 25 题 / 3 分钟、纯手动档位可选）；切后台 / 交卷自动补推，切回前台 2 分钟冷却节流。
  - **增量合并**：按每道题时间戳合并（含并发冲突自动重拉合并重试），多端同时刷题不丢进度。
  - **安全设计**：私人令牌仅存当前设备浏览器 `localStorage`，绝不写入仓库或代码；支持「复制配置串」（默认不含令牌）及导出/导入 `progress.json` 离线备份。
- **多端适配 & 深浅主题**：PC 侧栏 + 常驻答题卡，手机竖屏底部导航 + 弹出答题卡抽屉，支持浅色 / 深色主题切换。

## 本地运行

```bash
npm install
npm run dev      # 启动开发服务器
npm run build    # 构建纯静态产物到 dist/
npm run preview  # 本地预览 dist/
```

## 替换为你的题库（JSON 格式）

编辑 `public/data/` 下的 4 个文件后重新执行 `npm run build`：

### `questions.json`

```json
[
  {
    "id": "Q0001",
    "type": "single",
    "chapter": "第一章 示例",
    "stem": "题干内容（  ）。",
    "options": [
      { "key": "A", "text": "选项一" },
      { "key": "B", "text": "选项二" },
      { "key": "C", "text": "选项三" },
      { "key": "D", "text": "选项四" }
    ],
    "answer": "A",
    "sources": ["2025真题", "模拟卷"],
    "freq": 2,
    "examFreq": 1,
    "analysis": "直接引用选项文字解释考点，不写死 A/B/C/D 字母，以便兼容选项乱序。",
    "needsReview": false,
    "reviewNote": ""
  }
]
```

- `type`：`single`（单选，`answer` 为 `"A"`）、`multi`（多选，`answer` 为 `["A","B"]`）、`judge`（判断，`options` 设为 `[]`，`answer` 为 `"true"` 或 `"false"`）。
- `needsReview` / `reviewNote` 可选，用于高亮提示疑错或勘误说明。

### `papers.json`

```json
[
  {
    "id": "P01",
    "name": "2025.1 真题（A卷）",
    "category": "真题",
    "description": "可选描述",
    "durationMinutes": 90,
    "questionIds": ["Q0001", "Q0002"]
  }
]
```

### `subjective.json` & `notes.json`

直接参考仓库内 `public/data/subjective.json` 和 `public/data/notes.json` 示例即可。

## 免费上云部署

1. **Cloudflare Pages（推荐，国内直连较稳）**
   - `npm run build` 后将 `dist/` 目录（或打包的 zip）通过 Cloudflare Pages Direct Upload 上传，或关联你的仓库自动构建，即得 `https://xxx.pages.dev`。
2. **GitHub Pages**
   - 仓库已自带 `.github/workflows/pages.yml`（且 `vite.config.ts` 已设置 `base: './'`）。
   - 在 GitHub 仓库 `Settings → Pages → Source` 选择 **GitHub Actions**，推送到 `main` 即自动发布。
3. **GitLab Pages**
   - 仓库已自带 `.gitlab-ci.yml`，推送至支持 Pages 的 GitLab 默认分支即可自动部署。

## 开启 Gitee / GitLab 多端同步

1. **Gitee（推荐）**：新建**私有**仓库（如 `quiz-progress`）并勾选「使用 Readme 文件初始化」（生成 `master` 分支）；在「设置 → 安全设置 → 私人令牌」生成只勾选 `projects` 权限的令牌。
2. **GitLab / 极狐GitLab**：新建 **Private** 仓库并初始化 README；在仓库 `Settings → Access Tokens` 新建勾选 `api` 权限的令牌。
3. 打开网页进入 **「同步与设置」**，填入仓库路径（如 `你的用户名/quiz-progress`）与令牌，点击 **「测试连接并启用」** 即可自动创建并同步 `progress.json`。

## 许可协议

[MIT License](./LICENSE)
