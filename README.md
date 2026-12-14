<div align="center">

<img src="assets/app-icon.png" alt="SCHALE Desk App Icon" width="112" height="112" />

# SCHALE Desk

**把基沃托斯的学生请上你的 Mac 桌面——实时 3D 陪伴，顺手替你盯着 AI Agent 进度**

[![Platform](https://img.shields.io/badge/macOS-Apple%20Silicon-111827?style=flat-square&logo=apple&logoColor=white)](#-快速开始)
[![Version](https://img.shields.io/badge/version-v2.3.0-1ea8e0?style=flat-square)](CHANGELOG.md)
[![Engine](https://img.shields.io/badge/Electron%20%2B%20Babylon.js-3D%20Toon-b46cff?style=flat-square)](#-技术细节与其他-agent-接入)
[![License](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)

[界面预览](#-界面预览) · [核心亮点](#-核心亮点) · [互动方式](#-日常怎么玩) · [快速开始](#-快速开始) · [添加新角色](#-添加更多学生角色) · [隐私说明](#-隐私与安全)

<br />

<img src="docs/images/desktop-live.png" alt="SCHALE Desk 浅色晴空与深色暮光桌面悬浮效果" width="100%" />

<sub>透明悬浮在任意桌面与窗口之上 · 个性磨砂说话气泡 · 紧贴脚底的层叠 Agent 会话胶囊</sub>

</div>

---

> **首次使用**　公开版提供程序源码和两套角色配置示例。以下截图展示了本机加载角色包后的效果。模型和角色头像需自行准备，应用不会自动下载。

## ✨ 界面预览

主控窗口会根据当前角色自动切换视觉主题——从明亮的**晴空亚克力舞台**到暖金打光的**暮光演奏厅**，底座、光环纹章、按钮与气泡材质全部同步联动。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/images/stage-toki.png" alt="飞鸟马时 · 晴空亚克力舞台" width="100%" />
      <br />
      <b>飞鸟马时（CH0187）· 晴空亚克力舞台</b>
      <br />
      <sub>冷淡可靠的 C&C 完美女仆，重任务时着装阿比·埃舒</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/images/stage-hina.png" alt="礼服日奈 · 暮光演奏舞台" width="100%" />
      <br />
      <b>空崎日奈·礼服（CH0230）· 暮光演奏舞台</b>
      <br />
      <sub>安静温柔的暮光独奏者，空下来会拿出乐谱轻轻哼唱</sub>
    </td>
  </tr>
</table>

---

## 🌟 核心亮点

### 1. 看得见的 AI Agent 进度
不用反复切窗口确认 **Codex** 或 **Antigravity** 跑完没有：
- 任务正在推进、停下来等你拍板、刚收尾还是遇到报错，角色会通过姿态切换、情绪贴纸、台词气泡与脚底的**层叠任务胶囊**告诉你。
- 多条任务自动叠放，点开就能一眼看清状态，**点一下胶囊直达对应 Agent**，处理完毕后自动消隐。
- 小任务轻巧收尾，长耗时重任务与报错翻盘则送上完整庆祝演出。

### 2. 像真的住在桌面上的「活人感」
告别僵在单一待机姿势的“模型播放器”，平时闲着也有自己的小节奏：

<table>
  <tr>
    <td width="33.3%" align="center">
      <img src="docs/images/moment-music.png" alt="礼服日奈日常乐谱停留" width="100%" />
      <br />
      <b>多姿势小活动停留</b>
      <br />
      <sub>空闲时日奈会掏出乐谱练曲，时会整理仪容；一旦来新任务<b>零延迟打断响应</b></sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/images/moment-nap.png" alt="长时间空闲打盹微休眠" width="100%" />
      <br />
      <b>打盹与归来问候</b>
      <br />
      <sub>离开电脑久了会放慢呼吸、微微点头飘起 <code>Zzz</code>，你一回来立刻醒来打招呼</sub>
    </td>
    <td width="33.3%" align="center">
      <img src="docs/images/moment-mecha.png" alt="飞鸟马时阿比·埃舒稀有自检彩蛋" width="100%" />
      <br />
      <b>每日限量稀有彩蛋</b>
      <br />
      <sub>偶尔触发阿比·埃舒例行自检或独奏彩排，克制频次、保持长久新鲜感</sub>
    </td>
  </tr>
</table>

- **自主微视线**：鼠标静止时偶尔轻瞥四周、抬头看看自己的光环或微微歪头，移动鼠标瞬间恢复眼神跟随。
- **懂时间也懂陪伴**：每日首次早安问候、锁屏/休眠唤醒轻迎、切电池供电温柔提醒；本机静默记录相伴天数（`初见 → 熟络 → 默契`），慢慢解锁更亲近的回应，没有烦人的数值面板。

### 3. 单人、轮换，或双席同台
以**飞鸟马时**和**礼服日奈**的配置为例，角色包加载后可选择三种值班模式。
- **单人固定**：只留一位最喜欢的学生在桌面。
- **每日轮换**：自定义值班池，每天跨日自动换班。
- **双席并行**：两位学生同时驻场，可分别绑定 Codex 与 Antigravity；两人都闲着时还会彼此轻瞥、偶尔一唱一和聊上两句，一方收工时另一席也会转头轻瞥应援。

### 4. 好用，但绝不打扰
- 透明空白区域自动鼠标穿透，不抢窗口焦点、不挡代码编辑。
- 自动适应 60/30 FPS 待机降频、电池省电模式、全屏应用自动隐藏、勿扰静默与减少动态偏好。

---

## 🎮 日常怎么玩

| 操作 | 效果 |
| --- | --- |
| **单击角色不同部位** | 摸头、戳脸颊、点光环、碰装备都有专属回应与贴纸 |
| **连续轻抚 3 次** | 14 秒内温柔连续互动会触发二段害羞反应 |
| **头顶左右轻划** | 持续摸头，泛起红晕并飘出爱心 |
| **双击角色** | 直接唤起当前活跃或你指定的 Agent（Codex / Antigravity） |
| **按住拖动** | 拎起角色放到桌面任意角落，带真实阻尼轻摆与落地回弹 |
| **鼠标悬停** | 浮出轻巧三键（切形态 / 隐藏 / 打开舞台面板），下方胶囊自动平滑让位 |
| **`⌥ + 滚轮`** | 随时无级缩放桌宠大小 |
| **`⌘⌥⇧T`** | 全局快捷键一键显隐桌宠 |

---

## 🚀 快速开始

从 [GitHub Releases](https://github.com/princeAndRose/schale-desk/releases) 下载对应版本的 `SCHALE-Desk-vX.Y.Z-macOS-arm64.zip`，解压后将 `SCHALE Desk.app` 拖入「应用程序」。公开版采用本地临时签名，未经过 Apple 公证。若尚无已发布版本，可以按下文从源码运行。

### 运行环境
- **系统**：macOS（Apple Silicon / arm64）
- **开发依赖**：Node.js 22.12.0 或更高版本（如需打包 `.app`，需本机已安装 Xcode Command Line Tools）

### 安装与运行
```bash
git clone https://github.com/princeAndRose/schale-desk.git
cd schale-desk
npm ci

npm start
```

首次启动如果没有可用角色包，点击 **打开角色目录**，放入一个完整的角色文件夹，再点击 **刷新角色包**。每个角色文件夹应直接包含 `character.json`、`dialogue.json` 和配置中指定的模型文件。请仅使用你有权使用的资源。

### 打包成独立 macOS 应用
```bash
npm run package
```
默认在上级目录的 `macOS/` 中生成本地临时签名的 `SCHALE Desk.app`，仅含程序和示例配置。可使用 `SCHALE_PACKAGE_OUT` 指定其他输出目录。

仅供本机使用时，`npm run package:local` 会把源码目录 `characters/` 内的角色资源一起打包，默认输出到上级目录的 `macOS-local/`。该命令不会收集用户数据目录里的角色。请勿将含未获分发授权资源的构建上传至 Release。

### 维护者发布

在包含 [发布工作流](.github/workflows/release.yml) 的提交上创建并推送新版本标签。以下以 `v2.3.1` 为例。

```bash
git tag -a v2.3.1 -m "SCHALE Desk v2.3.1"
git push origin refs/tags/v2.3.1
```

- `vX.Y.Z` 发布正式版，`vX.Y.Z-rc.1` 等预发布标签会标记为 Pre-release。版本号来自标签，构建时只写入临时应用包。普通分支推送、删除标签和移动标签不会发布。
- [Actions](https://github.com/princeAndRose/schale-desk/actions/workflows/release.yml) 在 Apple Silicon 上运行测试并打包，解压复核签名、架构、版本和公开文件清单。校验通过后才发布 ZIP 与配套的 `.zip.sha256` 文件。两者下载到同一目录后，可用 `shasum -a 256 -c SCHALE-Desk-v2.3.1-macOS-arm64.zip.sha256` 校验。
- 在 Actions 中点击 **Run workflow** 可以按所选提交的 `package.json` 版本试构建，产物保留 3 天，不创建标签或 Release。也可在本机运行 `npm run release:macos -- v2.3.1-rc.1`，产物写入 `dist/`。

### 连接 Codex 与 Antigravity
打开主舞台窗口 → 切换到 **设置 → Agent 联动**，点击对应卡片的 **连接** 即可完成配置，点击 **测试** 可立刻在桌面看到联动效果：
- **Codex**：首次连接需在 Codex 的 Hooks 设置中手动确认信任脚本（本应用绝不擅自改写信任记录）；点击桌面任务胶囊可直达对应会话。
- **Antigravity**：一键管理专属命名 Hook，双击角色或点击胶囊即可唤起应用。

---

## 🧩 添加更多学生角色

SCHALE Desk 使用声明式 **Character Pack v1** 角色包格式，不需要改引擎代码就能扩展新角色：
1. 准备好角色的 `.glb` 模型、`character.json` 与 `dialogue.json`（参考仓库中的示例配置 [`characters/toki`](characters/toki) 与 [`characters/hina-dress`](characters/hina-dress)）。
2. 在主舞台底部立牌卡槽旁点击 **`+`** 打开用户角色目录，将新角色文件夹放进去，点击 **`刷新`** 立即生效。
3. 仓库自带完整的校验与自动裁切 3D 头像脚本，以及可直接交给 AI Agent 照着执行的接入指南 [skills/add-character/SKILL.md](skills/add-character/SKILL.md)：

```bash
# 扫描 GLB 骨骼、材质与动作清单
node scripts/inspect-character.cjs path/to/model.glb

# 静态校验并渲染生成 256×256 透明胸像头像
node scripts/verify-character.cjs your-character --user-dir /path/to/characters --write-avatar
```

---

## 🔒 隐私与安全

- **100% 纯本机运行**：零联网请求、零遥测上报、不监听任何 TCP 端口，仅通过本机私有权限 Unix Socket 接收 Agent 状态。
- **不碰你的隐私内容**：完整命令、代码文件内容、聊天全文与模型回答绝不转发也不写日志；只保留简短任务标题摘要存于内存，退出即清空。开启设置中的 **「严格隐私」** 后，连任务标题与项目名也会完全剥离。
- **轻量持久化**：本机仅保存你的偏好设置（`settings.json`）与相伴日期/互动次数（`life.json`），不含任何工作内容。

---

## 🛠 技术细节与其他 Agent 接入

<details>
<summary><b>展开查看：自定义 Agent 接入接口、数据目录与开发测试命令</b></summary>

### 接入其他 Agent
任何支持 Hook 或脚本触发的本机工具，都可以直接向私有 Unix Socket 发送 JSON 事件（状态支持 `idle` / `working` / `waiting` / `completed` / `error` / `closed`，并发任务使用不同 `sessionId`）：

```bash
curl --unix-socket "/tmp/toki-companion-$(id -u)/events.sock" \
  -H 'Content-Type: application/json' \
  -d '{"state":"working","eventKind":"turn_start","sessionId":"my-task","project":"my-app","titleHint":"检查布局"}' \
  http://localhost/event/my-agent
```

### 本机配置目录
- 默认目录：`~/Library/Application Support/SCHALE Desk/`
- 若检测到旧版 `~/Library/Application Support/Toki Companion/` 且新目录尚未创建，会自动平滑沿用原有设置与 Hook，不中断升级体验。

### 开发与测试
```bash
npm test                                               # 运行单元测试，无需安装角色模型

# 以下检查需要在源码的 characters/ 对应目录中放好真实模型
node scripts/verify-character.cjs toki --static-only   # 校验飞鸟马时角色包
node scripts/verify-character.cjs hina-dress --static-only  # 校验礼服日奈角色包
```

</details>

---

## 💛 致谢与声明

- 本项目为非商业开源同人作品。《蔚蓝档案（Blue Archive）》、角色名称及相关 3D 模型、贴图与动画的知识产权归各自权利方所有；本项目 [MIT 许可证](LICENSE) 仅适用于原创程序代码与图标，演示资源说明与第三方依赖清单见 [THIRD_PARTY.md](THIRD_PARTY.md)。
- 版本演进记录见 [CHANGELOG.md](CHANGELOG.md)。
