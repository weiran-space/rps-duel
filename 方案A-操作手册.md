# 方案 A 操作手册：把联机版发到微信里点开即玩

目标：得到一个 `https://...` 的网址，发到微信，朋友点开就能创建/加入房间对战。

全程大约 20–40 分钟，不需要写代码，不需要买服务器（用 Render 免费实例）。

---

## 第 0 步：先在本机确认游戏能跑（5 分钟）

1. 打开文件夹 `rps-duel`。
2. 双击 **`启动联机服务器.bat`**。
3. 会弹出一个黑色窗口，显示：
   ```
   本机：   http://localhost:3000
   局域网： http://192.168.x.x:3000
   ```
4. 在电脑浏览器打开 `http://localhost:3000`，点「创建房间」，记下 4 位房间号。
5. 再开一个**无痕窗口**（或另一台设备连同一 Wi-Fi），打开同样的地址，输入房间号加入。
6. 两边各出几张牌，确认能正常对战。
7. 关掉黑色窗口（或按 Ctrl+C）停止服务器。

> 这一步只是验证文件没缺。确认没问题再往下做。

---

## 第 1 步：注册 GitHub 并上传文件

Render 需要从一个 Git 仓库拉代码，所以先把文件放到 GitHub。

### 1.1 注册

1. 打开 [github.com](https://github.com)，点 **Sign up**。
2. 填邮箱、密码、用户名，完成验证。
3. 登录后点右上角 **+** → **New repository**。

### 1.2 建仓库

- **Repository name**：`rps-duel`
- 选 **Public**（公开；Render 免费版也能连私有库，但公开最简单）
- 其他都不用勾，点 **Create repository**。

### 1.3 上传文件

进入新仓库页面，点 **Add file** → **Upload files**。

然后：

1. 在电脑上打开 `rps-duel` 文件夹；
2. 按 `Ctrl+A` 全选文件夹里的**所有文件和文件夹**（注意：是文件夹里面的内容，不是 `rps-duel` 这个文件夹本身）；
3. 把它们拖进浏览器的上传区域；
4. 等文件列表出现后，点绿色按钮 **Commit changes**。

上传完成后，仓库首页应该能看到这些文件（在根目录）：

```
Dockerfile
engine.js
online.css
online.html
online.js
server.js
style.css
versus.css
versus.html
versus.js
index.html
game.js
```

**关键检查**：`Dockerfile` 必须在仓库根目录。如果它在一个子文件夹里（比如 `rps-duel/Dockerfile`），后面 Render 要设置 Root Directory，见 2.4。

> 如果网页上传总是失败（文件多、网络慢），可以装 **GitHub Desktop**：登录 → File → Add local repository → 选 `rps-duel` 文件夹 → Publish repository。效果一样。

---

## 第 2 步：在 Render 部署

### 2.1 注册 Render

1. 打开 [render.com](https://render.com)，点 **Get Started**。
2. 选 **GitHub** 登录并授权（只授权这个仓库即可）。
3. 免费套餐不需要付费；如果页面让你绑卡，说明你选到了付费实例，退回去选 Free。

### 2.2 新建 Web Service

1. 进入 Dashboard，点右上角 **New +** → **Web Service**。
2. 在仓库列表里找到 `rps-duel`，点 **Connect**。

### 2.3 填写配置

| 字段 | 填什么 |
| --- | --- |
| Name | `rps-duel`（名字会出现在网址里） |
| Region | **Singapore**（离国内最近） |
| Branch | `main` |
| Root Directory | 留空（文件在根目录时） |
| Runtime | **Docker** |
| Instance Type | **Free** |

其他保持默认，点 **Create Web Service**。

### 2.4 如果文件在子文件夹里

如果当初把整个 `rps-duel` 文件夹拖进了仓库，仓库里会是 `rps-duel/` 子目录，那么：

- **Root Directory** 填 `rps-duel`
- 或者 **Dockerfile Path** 填 `rps-duel/Dockerfile`

### 2.5 等部署

页面会显示构建日志，依次出现：

```
Using Dockerfile ...
Building image ...
Starting service ...
猜拳对决 · 联机服务器已启动
```

最后状态变成 **Live**，页面顶部会出现网址：

```
https://rps-duel-xxxx.onrender.com
```

这个网址就是你的游戏地址。

---

## 第 3 步：验证

1. 电脑浏览器打开这个 `https://...onrender.com`，应该看到「双人 · 局域网联机」的大厅。
2. 点「创建房间」，记下 4 位房间号。
3. 手机（微信或浏览器）打开同一个网址，输入名字和房间号，点「加入房间」。
4. 两边能互相出牌、翻牌、结算，就成功了。
5. 也可以在同一台电脑开两个窗口（一个无痕）测试。

> 第一次打开可能要等 30–60 秒（免费实例在冷启动），页面会先显示 Render 的加载页，这是正常的。

---

## 第 4 步：发到微信

1. 把 `https://...onrender.com` 直接发到微信好友/群。
2. 对方点开，微信内置浏览器会打开游戏大厅。
3. 你创建房间后，点右上角「邀请」→「复制链接」，把带房间号的链接发给对方：
   ```
   https://...onrender.com/?room=1234
   ```
   对方点开会自动填好房间号。
4. 两边都保持页面打开，开始对战。

**注意**：

- 微信可能提示「非官方网页，继续访问」，点继续即可。
- 免费实例 15 分钟无人访问会休眠；对局中客户端每 0.8 秒轮询一次，会保持唤醒。但如果中途长时间没人操作，实例可能休眠，房间会丢。
- 服务器重启/休眠后，页面会提示「房间已失效」，点「返回大厅」重新建房即可。
- 不要用 `http://`，一定用 `https://`。
- 刷新页面一般能自动回到原房间（客户端会记住本次会话）；如果换了浏览器或清了缓存，需要重新加入。

---

## 第 5 步：以后怎么更新

改了代码后：

1. 在 GitHub 仓库里找到对应文件 → 点铅笔图标编辑 → Commit changes；
2. 或者重新 Upload files 覆盖；
3. Render 默认会自动重新部署（Auto-Deploy），等 1–2 分钟即可。

想手动触发：Render 服务页 → **Manual Deploy** → **Deploy latest commit**。

---

## 常见问题

**Q：部署失败，日志说找不到 Dockerfile**
A：Dockerfile 不在仓库根目录。到 Render 的 Settings 里把 **Root Directory** 设成包含 Dockerfile 的目录。

**Q：打开是 502 / 一直转圈**
A：免费实例在冷启动，等 30–60 秒再刷新。还不行就看 Render 的 Logs，确认服务是 Live。

**Q：页面能打开，但点「创建房间」没反应**
A：打开浏览器控制台（F12）看 Network，确认 `/api/create` 返回 200；如果是 404/500，检查 `server.js` 是否在仓库里、服务是否用了 Docker 运行时。

**Q：微信里打不开 / 白屏**
A：先确认在手机浏览器里能打开；微信里点右上角「…」→「在浏览器打开」对比。若浏览器正常，多半是微信缓存，退出重进或换链接参数。

**Q：房间号失效 / 对方加入不了**
A：免费实例休眠或重启会清空内存里的房间。重新创建房间，把新链接发过去。

**Q：两个人不在同一个 Wi-Fi**
A：这就是本方案要解决的——现在用的是公网 Render 地址，不在同一 Wi-Fi 也能玩。只要双方都能访问这个网址。

**Q：GitHub 打不开/很慢**
A：国内访问 GitHub 不稳定，可以开代理，或用 GitHub Desktop 重试；也可以走下面的「国内服务器」方案。

---

## 国内更稳的方案（可选）

Render 在新加坡，国内访问有时慢。想更稳可以：

1. 买一台腾讯云/阿里云**轻量应用服务器**（2 核 2G 即可，几十元/月）；
2. 装 Docker，把 `rps-duel` 文件夹传上去；
3. 构建运行：
   ```bash
   docker build -t rps-duel .
   docker run -d -p 3000:3000 --name rps-duel rps-duel
   ```
4. 用 Caddy/Nginx 反向代理到 3000 并申请 HTTPS（自定义域名需要备案）。

---

## 只想玩人机 / 同屏（不需要服务器）

这两个模式是纯静态页面，不需要 Node 服务器：

- 打开 [app.netlify.com/drop](https://app.netlify.com/drop)；
- 把 `rps-duel` 文件夹拖进去；
- 得到一个 `https://...netlify.app` 网址；
- 打开 `/index.html`（人机）或 `/versus.html`（同屏）。

微信里发这个网址也能直接玩，只是不能两台设备联机。
