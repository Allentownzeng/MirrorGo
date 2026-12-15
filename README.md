# 镜速 MirrorGo

> 让 GitHub 快起来。

一个 **DSH bundle**：把 GitHub 链接转换成国内镜像，并**在本地实测速度**，自动复制最快的一条。装好后，在对话里发 GitHub 链接，Agent 会自动调用，不用你再问 AI 手动转链接。

**v0.1.4 起**：输入框下方多了一个常驻「⚡ 镜速转换」面板——不用每次都叫 Agent，粘贴链接就列出全部镜像、点一下即复制（纯前端拼接，秒出，不联网）。想知道哪条真正最快，再在对话里说「测速」。

**v0.1.5 起**：面板里直接点「测速」就能在本机并发实测、按耗时排序、★ 标出最快；并加入清华 / 阿里 / USTC / BFSU 的 GitHub Release 镜像（只对 `releases/download` 链接生效，白名单制，交给测速判断通否）。

- 中文名：**镜速**
- 调用名 / 包名：**`mirror-go`**
- 技能名：**`mirror-go`**（Agent 用这个名字调用）

## 功能

- 自动识别链接类型：下载类（Release / zip / raw / `.git`）拼 ghproxy 前缀；浏览类（仓库 / 代码 / README）换网页镜像域名
- **输入框常驻面板**：粘贴链接即列出全部镜像、一键复制；不测速、不联网、秒出
- **面板内一键测速**（v0.1.5）：面板点「测速」由本机 Node 并发实测全部候选，按耗时排序、★ 标最快，直接挑
- **并发测速**全部候选镜像，标出最快；原站作对照，区分「镜像失效」与「网络不通」
- **自动复制最快**的镜像到剪贴板
- 全程**本地测速**：用 Python 标准库直连，不经过任何云端服务器，测速数据不回传

## 安装

### 从 git 安装

```sh
dsh plugin --profile <你的profile> add git+https://github.com/Allentownzeng/MirrorGo.git
```

或在 DSH「插件 → 添加插件」里粘贴该 git 地址：
`https://github.com/Allentownzeng/MirrorGo.git`

### 本地安装

```sh
dsh plugin --profile web add /path/to/mirror-go
```

装完在「插件」列表确认 `镜速 MirrorGo` 一行已启用；新开一个对话发 GitHub 链接即可验证。

## 用法

### 方式一：输入框面板（推荐，最快）

输入框下方点「⚡ 镜速转换」展开面板，粘贴 GitHub 链接，立即列出全部镜像地址，每条右侧「复制」一键复制。这一步只拼链接、不测速，纯本地前端完成。

### 方式二：对话里调用

对话里说：
- 「帮我找这个仓库的镜像」+ 贴 GitHub 链接
- 「GitHub 下载太慢，加速一下」
- 或直接发一个 `github.com` 链接

Agent 会输出实测结果与最快镜像，例如：

```
链接类型：网页浏览 · 镜像域名
GitHub 原站：384ms 可访问
[1] https://bgithub.xyz/vuejs/vue   超时/不可达
[2] https://gitclone.com/vuejs/vue  620ms · 最快
...
最快：https://gitclone.com/vuejs/vue
已复制最快链接到剪贴板。
```

也可直接跑脚本：

```sh
python3 assets/scripts/gh-mirror.py "<GitHub 链接>"
python3 assets/scripts/gh-mirror.py "<链接>" --json --no-copy
```

参数：`--json`（机器可读）、`--timeout N`（默认 8 秒）、`--no-copy`。

## 内置镜像

镜像是**候选池**，不是「保证可用」清单——每条都在你本机实测，谁通用谁。同一条镜像在不同网络下表现不同，所以列表只增不删：某条在你这挂了，别人网络下也许还能用。

| 类型 | 镜像 |
|---|---|
| 文件下载加速 | `ghproxy.net`、`gh-proxy.com`、`moeyy.cn/gh-proxy`、`github.akams.cn`、`ghfast.top`、`ghproxy.cn`、`ghproxy.cc`、`ghproxy.link`、`gh-proxy.net`、`github.moeyy.xyz`、`ghproxy-9d2.pages.dev`、`gh.llkk.cc`、`hub.fastgit.org`、`gh-proxy.org`、`proxy.ghproxy.cn`、`ghp.li`、`ghproxy.my`、`download.fastgit.org`、`ghfile.geeknote.cn` |
| 网页浏览 | `bgithub.xyz`、`kkgithub.com`、`gitclone.com`、`github.ur1.fun`、`github.com.cnpmjs.org`、`ghfast.top`、`github.moeyy.xyz`、`gitcode.net`、`hub.fastgit.xyz`、`bgithub.me`、`hub.gitmirror.com`、`u2g.apskun.com` |
| GitHub Release 专用（v0.1.5，仅 `releases/download` 链接） | 清华 `mirrors.tuna.tsinghua.edu.cn/github-release/`、阿里 `mirrors.aliyun.com/github/releases/`、USTC `mirrors.ustc.edu.cn/github-release/`、BFSU `mirrors.bfsu.edu.cn/github-release/` |

> 高校/云镜像是**白名单制**，只镜像部分热门项目的 release（如清华的 git-for-windows、阿里的 NVIDIA 等），不是通用代理；没收录的项目会超时，属正常，测速会自动跳过。

想加镜像就往 `assets/scripts/gh-mirror.py` 顶部的 `DL_PREFIXES` / `WEB_MIRRORS` **末尾追加**（不要删旧的），并同步 `client.js` 顶部同名的两份列表（面板也要认得）。

## 结构

```
mirror-go/
├── index.js                    # 注册技能 + v0.1.5 本地测速路由 /mirror-go/speedtest
├── client.js                   # 输入框下方常驻面板：拼链接 + 一键测速排序 + 复制
├── cordis.patch.yml            # bundle 插件行
├── package.json                # 包名 mirror-go
├── icon.svg                    # 图标
├── locale/{zh,en}.json         # 显示元数据
├── docs/DETAIL.md              # 插件详情页
├── assets/
│   ├── SKILL.md                # 技能正文
│   └── scripts/gh-mirror.py    # 零依赖测速脚本
└── README.md
```

## 版本

- **0.1.5** — 面板内一键测速（本机 Node 并发实测、按耗时排序、★ 标最快，走同源路由绕开跨域）；新增清华 / 阿里 / USTC / BFSU GitHub Release 镜像（仅 `releases/download` 链接，白名单制）；三处（脚本 / Host / 面板）镜像列表同步。
- **0.1.4** — 新增输入框下方常驻「镜速转换」面板（粘贴链接→列出全部镜像→一键复制，纯前端不联网）；镜像候选池再扩充（新增 `gh-proxy.org`、`proxy.ghproxy.cn`、`ghp.li` 等国内镜像，仍只增不删）；面板与脚本两份镜像列表保持一致。
- **0.1.3** — 扩充镜像候选池（下载 +网页，只增不删）；修复所有镜像都不可达时 `fastest` 误指第一条超时链接的问题，改为明确「没有可用镜像」。
- **0.1.2** — 镜速 MirrorGo：并发测速 + 原站对照 + 本地测速保证

## License

MIT
