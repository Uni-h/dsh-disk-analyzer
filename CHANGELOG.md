# Changelog

## 1.0.2

- 修复 npm 包内 `client.js` 的模块 id 仍是旧的 `@local/dsh-disk-analyzer`：安装后客户端半边加载失败，右侧栏「磁盘空间」面板和侧栏底部按钮不会出现。
- `scripts/verify-pack.mjs` 增加校验：`client.js` 的 loader id 与 `cordis.patch.yml` 的 `name` 必须等于包名。

## 1.0.1

- README 增加安装说明与右侧栏面板截图。

## 1.0.0

- 首次公开发布：DeepSeek Harness 右侧栏「磁盘空间」面板。
- 只读扫描磁盘或目录，按「可清理 / 需确认 / 别乱动」三档给出报告。
- 行内操作全部先确认：移到回收站、移动到…、永久删除、清空临时文件。
- 需要时通过 Windows UAC 申请管理员权限并重试。
- 报告写入工作区 `disk-reports/`，刷新页面后仍可读取。
