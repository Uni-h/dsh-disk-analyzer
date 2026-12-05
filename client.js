window.__ModuleLoader__.load({
  id: '@unihc/dsh-disk-analyzer',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef, useCallback } = React

    const NS = 'diskAnalyzer'
    const TAB_ID = '@local/dsh-disk-analyzer/panel'
    const TAB_KIND = 'disk-analyzer'
    const OP_FLAG = 'dsh.disk-analyzer.opened.v1'
    const ROOT_KEY = 'dsh.disk-analyzer.root.v1'

    const zh = {
      title: '磁盘空间',
      guide: '只读扫描磁盘，按可清理 / 需确认 / 别乱动三档给出清理方案',
      readOnly: '只读扫描',
      refresh: '刷新',
      refreshFailed: '刷新报告失败',
      start: '开始分析',
      cancel: '取消',
      scanning: '正在扫描',
      scanningHint: '首次扫描系统盘约 30–60 秒',
      noReport: '还没有分析结果',
      noReportHint: '选好目录后点「开始分析」；目录留空表示当前系统盘。',
      rootPlaceholder: '留空 = 当前系统盘',
      chooseDir: '选择目录',
      pickFailed: '无法打开目录选择器',
      reportPath: '报告文件',
      total: '扫描占用',
      volumeTotal: '磁盘总量',
      free: '当前可用',
      clean: '可清理',
      confirm: '需确认',
      keep: '别乱动',
      unclassified: '未归类',
      reclaimNow: '现在可释放',
      reclaimAfter: '确认后最多可释放',
      recycled: '回收站待清空',
      freed: '本次已释放',
      scanRoot: '本次扫描',
      nextScan: '扫描目录（留空 = 当前系统盘）',
      spaceGroup: '空间',
      tierGroup: '三档',
      estimateGroup: '估算',
      largestChildren: '里面最大的子目录',
      largestFilesInside: '里面最大的文件（≥100 MB）',
      insideDir: '里面最大目录',
      insideFile: '里面最大文件',
      askAi: 'AI 解读',
      aiExplanation: 'AI 解读',
      aiWorking: 'AI 解读中…',
      aiDone: 'AI 解读已生成',
      aiRequested: '已请求 AI 解读，回复会出现在对话里（会消耗一次模型请求）。',
      recommendations: '建议先做',
      containers: '系统/个人目录（只读参考）',
      containersHint: '这些目录不整目录操作，请进入后逐项确认或使用系统工具。',
      topDirs: '占用最大的目录',
      topFiles: '最大的文件',
      search: '搜索路径、类别或后果',
      sortDesc: '大小从大到小',
      sortAsc: '从小到大',
      riskLow: '低风险',
      riskMedium: '中风险',
      riskHigh: '高风险',
      consequence: '删了会怎样',
      why: '为什么占空间',
      action: '建议动作',
      copyPath: '复制路径',
      copied: '已复制',
      copyFailed: '复制失败',
      copyReport: '复制 Markdown 报告',
      showRemoved: '显示已处理',
      hideRemoved: '隐藏已处理',
      removed: '已处理',
      scanTime: '扫描时间',
      elapsed: '用时',
      files: '文件',
      errors: '个目录无法读取',
      truncated: '仅显示前 {n} 项，共 {total} 项；完整数据见报告文件',
      noItems: '没有匹配的条目',
      opTool: '处理方式',
      opTrash: '移到回收站',
      opMove: '移动到其他目录',
      opDelete: '永久删除',
      inUseTitle: '有进程正在占用',
      inUseHint: '关闭这些进程会丢失它们未保存的数据；系统服务会弹出 UAC。建议先正常退出相关应用。',
      closeProcessesRetry: '关闭占用进程并重试',
      service: '服务',
      opEmpty: '清空临时文件',
      opTrashTitle: '移到回收站',
      opMoveTitle: '移动到其他目录',
      opDeleteTitle: '永久删除',
      opEmptyTitle: '清空临时文件',
      opTrashDesc: '将「{path}」移到回收站？可恢复；回收站仍占用空间，清空后才释放。',
      opMoveDesc: '选择目标目录。跨盘移动会先复制再删除源，可能较久；中断会保留源。',
      opDeleteDesc: '删除后无法恢复。仅「可清理」档开放。请输入「删除」确认。',
      opEmptyDesc: '删除目录里的内容，保留目录本身；占用中的文件会跳过。',
      trashLargeWarning: '回收站容量有限；超过配额的大项目可能放不进去，失败时请改用「移动到…」或「永久删除」。',
      waitForOp: '该操作必须完成，请稍候；不要关闭会话或页面。',
      target: '目标目录',
      confirmDelete: '输入「删除」',
      confirmEmptyBin: '输入「清空」',
      confirmAction: '确认',
      back: '返回',
      running: '正在执行…',
      opDone: '操作完成',
      opFailed: '操作失败',
      needAdmin: '需要管理员权限',
      needAdminDesc: '点击「申请管理员权限」后 Windows 会弹出 UAC，请选择「是」；拒绝则不会执行。',
      applyAdmin: '申请管理员权限并重试',
      adminDenied: '未获得管理员权限，操作未执行',
      adminUnsupported: '移动需要管理员权限；请以管理员身份运行 DSH，或换一个目标目录。',
      openCleanmgr: '打开磁盘清理',
      copyCommand: '复制命令',
      openRecycleBin: '打开回收站',
      emptyRecycleBin: '清空回收站',
      emptyBinTitle: '清空回收站',
      emptyBinDesc: '永久删除回收站中的文件，无法恢复。请输入「清空」确认。',
      systemTool: '系统工具',
      noSession: '请先打开一个会话',
      openPanel: '打开磁盘空间',
      toolNotReady: '磁盘分析命令不可用，请重启 DSH 后再试',
      reportCorrupt: '报告文件损坏，请重新分析',
      reportMissing: '还没有报告文件，先分析一次',
      busy: '该会话已有磁盘操作正在进行，请稍后再试',
      dismiss: '知道了',
      scanFailed: '分析失败',
      scanCanceled: '已取消',
      reportUpdated: '报告已更新',
      showDetails: '展开',
      hideDetails: '收起',
      tierAll: '全部',
      systemToolUnavailable: '该操作请在系统工具里完成',
      chooseTargetFirst: '请先选择目标目录',
      loads: '加载中…',
      openSettings: '打开设置',
      recycleBin: '回收站',
    }

    const en = {
      title: 'Disk space',
      guide: 'Read-only scan grouped into safe to clean, needs confirmation, and leave alone',
      readOnly: 'Read-only scan',
      refresh: 'Refresh',
      refreshFailed: 'Failed to refresh the report',
      start: 'Analyze',
      cancel: 'Cancel',
      scanning: 'Scanning',
      scanningHint: 'The first system-drive scan takes about 30–60 seconds',
      noReport: 'No report yet',
      noReportHint: 'Pick a folder and press Analyze; an empty folder means the current system drive.',
      rootPlaceholder: 'Empty = current system drive',
      chooseDir: 'Choose folder',
      pickFailed: 'Could not open the folder picker',
      reportPath: 'Report file',
      total: 'Scanned',
      volumeTotal: 'Volume total',
      free: 'Free',
      clean: 'Safe to clean',
      confirm: 'Needs confirmation',
      keep: "Don't touch",
      unclassified: 'Unclassified',
      reclaimNow: 'Free now',
      reclaimAfter: 'Free after confirming',
      recycled: 'In Recycle Bin',
      freed: 'Freed this session',
      scanRoot: 'Scanned',
      nextScan: 'Scan folder (empty = current system drive)',
      spaceGroup: 'Space',
      tierGroup: 'Tiers',
      estimateGroup: 'Estimate',
      largestChildren: 'Largest subfolders inside',
      largestFilesInside: 'Largest files inside (≥100 MB)',
      insideDir: 'Largest folder inside',
      insideFile: 'Largest file inside',
      askAi: 'Ask AI',
      aiExplanation: 'AI explanation',
      aiWorking: 'Analyzing…',
      aiDone: 'AI explanation ready',
      aiRequested: 'AI analysis requested; the reply will appear in the chat (one model request).',
      recommendations: 'Do first',
      containers: 'System/personal folders (context only)',
      containersHint: 'These are not operated on as a whole; open them and confirm item by item, or use a system tool.',
      topDirs: 'Largest directories',
      topFiles: 'Largest files',
      search: 'Search path, category, or consequence',
      sortDesc: 'Largest first',
      sortAsc: 'Smallest first',
      riskLow: 'Low risk',
      riskMedium: 'Medium risk',
      riskHigh: 'High risk',
      consequence: 'If deleted',
      why: 'Why it takes space',
      action: 'Suggested action',
      copyPath: 'Copy path',
      copied: 'Copied',
      copyFailed: 'Copy failed',
      copyReport: 'Copy Markdown report',
      showRemoved: 'Show handled',
      hideRemoved: 'Hide handled',
      removed: 'Handled',
      scanTime: 'Scanned',
      elapsed: 'Elapsed',
      files: 'files',
      errors: 'unreadable directories',
      truncated: 'Showing the first {n} of {total} items; see the report file for everything.',
      noItems: 'No matching items',
      opTool: 'How to handle',
      opTrash: 'Move to Recycle Bin',
      opMove: 'Move to another folder',
      opDelete: 'Delete permanently',
      inUseTitle: 'Processes are using this item',
      inUseHint: 'Closing them can lose unsaved data; services will prompt for UAC. Prefer quitting the app normally first.',
      closeProcessesRetry: 'Close processes and retry',
      service: 'service',
      opEmpty: 'Empty temp files',
      opTrashTitle: 'Move to Recycle Bin',
      opMoveTitle: 'Move to another folder',
      opDeleteTitle: 'Delete permanently',
      opEmptyTitle: 'Empty temporary files',
      opTrashDesc: 'Move "{path}" to the Recycle Bin? It is recoverable; the bin still uses space until emptied.',
      opMoveDesc: 'Choose a destination. A cross-volume move copies first, then removes the source; cancelling keeps the source.',
      opDeleteDesc: 'This cannot be undone. Only available for the safe-to-clean tier. Type "删除" to confirm.',
      opEmptyDesc: 'Delete the contents and keep the directory; files in use are skipped.',
      trashLargeWarning: 'The Recycle Bin has a size quota; very large items may not fit. If it fails, use Move to… or Delete permanently.',
      waitForOp: 'This operation must finish; please wait and do not close the session or page.',
      target: 'Destination',
      confirmDelete: 'Type 删除',
      confirmEmptyBin: 'Type 清空',
      confirmAction: 'Confirm',
      back: 'Back',
      running: 'Working…',
      opDone: 'Done',
      opFailed: 'Operation failed',
      needAdmin: 'Administrator permission required',
      needAdminDesc: 'Windows will show a UAC prompt. Choose Yes to continue; choosing No changes nothing.',
      applyAdmin: 'Request admin rights and retry',
      adminDenied: 'Administrator permission was not granted; nothing changed',
      adminUnsupported: 'Moving needs administrator permission here; run DSH as administrator or choose another destination.',
      openCleanmgr: 'Open Disk Cleanup',
      copyCommand: 'Copy command',
      openRecycleBin: 'Open Recycle Bin',
      emptyRecycleBin: 'Empty Recycle Bin',
      emptyBinTitle: 'Empty Recycle Bin',
      emptyBinDesc: 'Permanently deletes everything in the Recycle Bin. Type "清空" to confirm.',
      systemTool: 'System tool',
      noSession: 'Open a session first',
      openPanel: 'Open Disk space',
      toolNotReady: 'The disk command is unavailable; restart DSH and try again',
      reportCorrupt: 'The report file is corrupt; analyze again',
      reportMissing: 'No report file yet; analyze first',
      busy: 'Another disk operation is running in this session',
      dismiss: 'Dismiss',
      scanFailed: 'Analysis failed',
      scanCanceled: 'Cancelled',
      reportUpdated: 'Report updated',
      showDetails: 'Expand',
      hideDetails: 'Collapse',
      tierAll: 'All',
      systemToolUnavailable: 'Use the system tool for this item',
      chooseTargetFirst: 'Choose a destination first',
      loads: 'Loading…',
      openSettings: 'Open settings',
      recycleBin: 'Recycle Bin',
    }

    const CSS = `
.dsh-disk-root { display:flex; flex-direction:column; height:100%; min-height:0; color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.5; }
.dsh-disk-header { display:flex; align-items:center; gap:8px; padding:12px 12px 8px; }
.dsh-disk-title { font-size:14px; font-weight:600; margin:0; }
.dsh-disk-badge { font-size:11px; color:var(--dsw-alias-label-secondary); border:1px solid var(--dsw-alias-border-l1); border-radius:999px; padding:1px 7px; }
.dsh-disk-grow { flex:1; }
.dsh-disk-btn { appearance:none; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); border-radius:8px; padding:5px 10px; font:inherit; font-size:12px; cursor:pointer; white-space:nowrap; }
.dsh-disk-btn:hover { background:var(--dsw-alias-bg-layer-2); }
.dsh-disk-btn:disabled { opacity:.5; cursor:not-allowed; }
.dsh-disk-btn.primary { border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-brand-primary); }
.dsh-disk-btn.danger { border-color:var(--dsw-alias-state-error-primary); color:var(--dsw-alias-state-error-primary); }
.dsh-disk-btn.ghost { border-color:transparent; background:transparent; color:var(--dsw-alias-label-secondary); }
.dsh-disk-btn.ghost:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
.dsh-disk-scan { display:flex; gap:6px; padding:0 12px 8px; flex-wrap:wrap; align-items:center; }
.dsh-disk-input { flex:1 1 140px; min-width:0; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); border-radius:8px; padding:5px 8px; font:inherit; font-size:12px; }
.dsh-disk-input::placeholder { color:var(--dsw-alias-label-secondary); }
.dsh-disk-progress { padding:0 12px 8px; color:var(--dsw-alias-label-secondary); font-size:12px; display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.dsh-disk-spinner { width:12px; height:12px; border-radius:50%; border:2px solid var(--dsw-alias-border-l2); border-top-color:var(--dsw-alias-brand-primary); animation:dsh-disk-spin .8s linear infinite; }
@keyframes dsh-disk-spin { to { transform:rotate(360deg); } }
.dsh-disk-body { flex:1; min-height:0; overflow:auto; padding:0 18px 16px 12px; scrollbar-gutter:stable; }
.dsh-disk-body:focus { outline:none; }
.dsh-disk-rootline { padding:0 12px 6px; color:var(--dsw-alias-label-secondary); font-size:11px; word-break:break-all; }
.dsh-disk-scan-label { padding:0 12px 4px; color:var(--dsw-alias-label-secondary); font-size:11px; }
.dsh-disk-banner { margin:0 0 10px; padding:8px 10px; border-radius:8px; font-size:12px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); display:flex; gap:8px; align-items:flex-start; }
.dsh-disk-banner.error { border-color:var(--dsw-alias-state-error-primary); color:var(--dsw-alias-state-error-primary); }
.dsh-disk-banner.warn { border-color:var(--dsw-alias-state-warn-primary); }
.dsh-disk-banner.info { border-color:var(--dsw-alias-brand-primary); }
.dsh-disk-summary-group { margin:4px 0 8px; }
.dsh-disk-summary-title { color:var(--dsw-alias-label-secondary); font-size:11px; margin:0 0 4px; }
.dsh-disk-summary { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px; margin:0; }
.dsh-disk-metric { background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); border-radius:8px; padding:6px 8px; min-width:0; }
.dsh-disk-metric-label { color:var(--dsw-alias-label-secondary); font-size:11px; }
.dsh-disk-metric-value { font-size:14px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dsh-disk-metric-value.clean { color:var(--dsw-alias-state-success-primary); }
.dsh-disk-metric-value.confirm { color:var(--dsw-alias-state-warn-primary); }
.dsh-disk-metric-value.keep { color:var(--dsw-alias-label-secondary); }
.dsh-disk-metric-value.brand { color:var(--dsw-alias-brand-primary); }
.dsh-disk-section { margin:12px 0 0; }
.dsh-disk-section-title { font-weight:600; margin-bottom:6px; }
.dsh-disk-muted { color:var(--dsw-alias-label-secondary); font-size:12px; }
.dsh-disk-rec { display:flex; flex-direction:column; gap:6px; }
.dsh-disk-rec-item { background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); border-radius:8px; padding:8px 10px; }
.dsh-disk-rec-top { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.dsh-disk-rec-path { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:12px; word-break:break-all; }
.dsh-disk-rec-action { color:var(--dsw-alias-label-secondary); font-size:12px; }
.dsh-disk-tabs { display:flex; gap:4px; overflow:auto; padding:2px 0; margin:10px 0 6px; }
.dsh-disk-tab { border:1px solid transparent; background:transparent; color:var(--dsw-alias-label-secondary); border-radius:999px; padding:4px 10px; font:inherit; font-size:12px; cursor:pointer; white-space:nowrap; }
.dsh-disk-tab.active { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); border-color:var(--dsw-alias-border-l1); }
.dsh-disk-tools { display:flex; gap:6px; align-items:center; margin-bottom:8px; }
.dsh-disk-tools .dsh-disk-input { flex:1; }
.dsh-disk-list { display:flex; flex-direction:column; gap:6px; }
.dsh-disk-row { background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); border-radius:8px; overflow:hidden; }
.dsh-disk-row.removed { opacity:.6; }
.dsh-disk-row-head { display:block; width:100%; text-align:left; background:transparent; border:0; color:inherit; font:inherit; padding:8px 10px; cursor:pointer; }
.dsh-disk-row-head:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:-2px; }
.dsh-disk-row-top { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
.dsh-disk-size { margin-left:auto; font-weight:600; font-variant-numeric:tabular-nums; }
.dsh-disk-chevron { margin-left:4px; color:var(--dsw-alias-label-secondary); font-size:13px; }
.dsh-disk-path { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:12px; word-break:break-all; margin-top:2px; }
.dsh-disk-consequence { color:var(--dsw-alias-label-secondary); font-size:12px; margin-top:2px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.dsh-disk-inside { color:var(--dsw-alias-label-secondary); font-size:11px; margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dsh-disk-details { border-top:1px solid var(--dsw-alias-border-l1); padding:8px 10px; display:flex; flex-direction:column; gap:6px; }
.dsh-disk-detail-label { color:var(--dsw-alias-label-secondary); font-size:11px; }
.dsh-disk-detail-text { font-size:12px; white-space:pre-wrap; }
.dsh-disk-ai { border-top:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-2); padding:8px 10px; }
.dsh-disk-ai-head { display:flex; gap:8px; align-items:baseline; flex-wrap:wrap; margin-bottom:4px; }
.dsh-disk-ai-title { font-weight:600; font-size:12px; color:var(--dsw-alias-label-primary); }
.dsh-disk-ai-text { font-size:12px; color:var(--dsw-alias-label-primary); white-space:pre-wrap; word-break:break-word; }
.dsh-disk-subitem { display:flex; gap:8px; align-items:baseline; font-size:12px; padding:1px 0; }
.dsh-disk-subitem .dsh-disk-path { flex:1; margin:0; white-space:normal; overflow-wrap:anywhere; }
.dsh-disk-subitem .dsh-disk-size { flex:none; }
.dsh-disk-actions { display:flex; gap:6px; flex-wrap:wrap; margin-top:2px; }
.dsh-disk-pill { font-size:11px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; padding:1px 7px; white-space:nowrap; }
.dsh-disk-pill.clean { color:var(--dsw-alias-state-success-primary); border-color:var(--dsw-alias-state-success-primary); }
.dsh-disk-pill.confirm { color:var(--dsw-alias-state-warn-primary); border-color:var(--dsw-alias-state-warn-primary); }
.dsh-disk-pill.keep { color:var(--dsw-alias-label-secondary); }
.dsh-disk-pill.low { color:var(--dsw-alias-state-success-primary); }
.dsh-disk-pill.medium { color:var(--dsw-alias-state-warn-primary); }
.dsh-disk-pill.high { color:var(--dsw-alias-state-error-primary); }
.dsh-disk-empty { text-align:center; padding:28px 12px; color:var(--dsw-alias-label-secondary); }
.dsh-disk-empty-title { color:var(--dsw-alias-label-primary); font-weight:600; margin-bottom:6px; }
.dsh-disk-bars { display:flex; flex-direction:column; gap:5px; }
.dsh-disk-bar-row { display:grid; grid-template-columns:1fr auto; gap:8px; align-items:center; font-size:12px; }
.dsh-disk-bar-path { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:ui-monospace,SFMono-Regular,Consolas,monospace; }
.dsh-disk-bar-track { grid-column:1 / -1; height:5px; background:var(--dsw-alias-bg-layer-2); border-radius:999px; overflow:hidden; }
.dsh-disk-bar-fill { height:100%; background:var(--dsw-alias-brand-primary); }
.dsh-disk-topfile { display:flex; gap:8px; align-items:center; font-size:12px; padding:2px 0; }
.dsh-disk-topfile .dsh-disk-path { margin:0; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dsh-disk-footer-info { margin-top:14px; padding-top:10px; border-top:1px solid var(--dsw-alias-border-l1); color:var(--dsw-alias-label-secondary); font-size:11px; display:flex; flex-direction:column; gap:4px; }
.dsh-disk-footer-actions { display:flex; gap:6px; flex-wrap:wrap; margin-top:6px; }
.dsh-disk-confirm { padding:4px 0; display:flex; flex-direction:column; gap:10px; }
.dsh-disk-confirm-title { font-weight:600; font-size:14px; }
.dsh-disk-confirm-path { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:12px; word-break:break-all; color:var(--dsw-alias-label-secondary); }
.dsh-disk-confirm-note { font-size:12px; color:var(--dsw-alias-label-secondary); }
.dsh-disk-confirm-actions { display:flex; gap:8px; flex-wrap:wrap; }
.dsh-disk-admin { border:1px solid var(--dsw-alias-state-warn-primary); border-radius:8px; padding:8px 10px; font-size:12px; }
`

    const FOOTER_CSS = `
.dsh-disk-footer-btn { display:flex; align-items:center; gap:8px; height:28px; padding:0 8px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:13px; line-height:1; cursor:pointer; max-width:100%; }
.dsh-disk-footer-btn:hover { background:var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.14)); color:var(--dsw-alias-label-primary); }
.dsh-disk-footer-btn:focus-visible { outline:2px solid var(--dsw-alias-border-selected, #4d6bfe); outline-offset:2px; }
.dsh-disk-footer-btn:disabled { opacity:.5; cursor:not-allowed; }
.dsh-disk-footer-btn svg { flex:none; display:block; }
.dsh-disk-footer-label { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
`

    function fmtBytes(bytes) {
      const units = ['B', 'KB', 'MB', 'GB', 'TB']
      let value = Number(bytes) || 0
      let index = 0
      while (value >= 1024 && index < units.length - 1) {
        value /= 1024
        index += 1
      }
      const digits = index === 0 || value >= 100 ? 0 : 1
      return `${value.toFixed(digits)} ${units[index]}`
    }

    function fmtDate(iso) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return String(iso ?? '')
      const pad = value => String(value).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    }

    function pickLang() {
      return String(document.documentElement.lang || '').toLowerCase().startsWith('zh') ? 'zh' : 'en'
    }

    function localGet(key) {
      try { return localStorage.getItem(key) } catch { return null }
    }

    function localSet(key, value) {
      try { localStorage.setItem(key, value) } catch { /* ignore */ }
    }

    function parseJson(text) {
      try { return JSON.parse(text) } catch { return undefined }
    }

    function isAbort(error) {
      if (!error) return false
      const name = String(error.name ?? '')
      const code = String(error.code ?? '')
      return name === 'AbortError' || code === 'ABORTED' || code === 'gateway/cancelled' || /abort/i.test(String(error.message ?? ''))
    }

    function errorText(error) {
      if (!error) return ''
      if (typeof error === 'string') return error
      const code = error.code ? `[${error.code}] ` : ''
      return code + String(error.message ?? error)
    }

    async function copyText(text) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        return false
      }
    }

    function reportPathFor(sessionId) {
      return `disk-reports/disk-${sessionId}.json`
    }

    function normalizeCommandResult(res, t) {
      if (!res || res.ok !== true) {
        return { ok: false, code: res?.error?.code ?? 'REMOTE', message: res?.error?.message ?? '' }
      }
      if (res.value === undefined) return { ok: false, code: 'NO_COMMAND', message: t('toolNotReady') }
      const result = res.value.result
      if (!result) return { ok: false, code: 'NO_RESULT', message: t('opFailed') }
      const parsed = parseJson(result.text ?? '')
      if (parsed !== undefined && parsed !== null && typeof parsed === 'object') return parsed
      return { ok: result.kind === 'success', code: result.kind === 'success' ? 'NO_DATA' : 'ERR', message: result.text ?? '' }
    }

    function markdownFor(report) {
      const zhLang = report.lang !== 'en'
      const lines = []
      lines.push(`${zhLang ? '磁盘分析' : 'Disk analysis'}：${report.root}`)
      lines.push(`${zhLang ? '扫描时间' : 'Scanned'}：${fmtDate(report.scanned_at)}，${report.elapsed_seconds}s，${report.totals.files} ${zhLang ? '文件' : 'files'}`)
      lines.push(`${zhLang ? '可清理' : 'Safe'} ${fmtBytes(report.summary.clean_bytes)}；${zhLang ? '需确认' : 'Confirm'} ${fmtBytes(report.summary.confirm_bytes)}；${zhLang ? '别乱动' : 'Leave alone'} ${fmtBytes(report.summary.keep_bytes)}`)
      if (report.recommendations.length > 0) {
        lines.push('')
        lines.push(zhLang ? '建议先做：' : 'Do first:')
        report.recommendations.forEach((item, index) => {
          lines.push(`${index + 1}. ${fmtBytes(item.bytes)}  ${item.path}  ${item.action}`)
        })
      }
      for (const tier of ['clean', 'confirm', 'keep']) {
        const items = report.items.filter(item => item.removed === undefined && item.tier === tier)
        if (items.length === 0) continue
        lines.push('')
        lines.push(`## ${tier}`)
        for (const item of items) {
          lines.push(`- ${fmtBytes(item.bytes)}  ${item.path}  (${item.risk})`)
          lines.push(`  ${zhLang ? '删了会怎样' : 'If deleted'}：${item.consequence}`)
          lines.push(`  ${zhLang ? '建议' : 'Action'}：${item.action}`)
        }
      }
      return lines.join('\n')
    }

    function DriveIcon({ size = 16 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, focusable: 'false',
      },
      h('rect', { x: 2.4, y: 3.6, width: 11.2, height: 8.8, rx: 2.2, stroke: 'currentColor', strokeWidth: 1.4 }),
      h('path', { d: 'M2.4 8.9h11.2', stroke: 'currentColor', strokeWidth: 1.4 }),
      h('circle', { cx: 5.1, cy: 10.7, r: 0.85, fill: 'currentColor' }),
      h('circle', { cx: 7.5, cy: 10.7, r: 0.85, fill: 'currentColor' }))
    }

    function TierPill({ tier, t }) {
      const label = tier === 'clean' ? t('clean') : tier === 'confirm' ? t('confirm') : t('keep')
      return h('span', { className: `dsh-disk-pill ${tier}` }, label)
    }

    function RiskPill({ risk, t }) {
      const label = risk === 'low' ? t('riskLow') : risk === 'medium' ? t('riskMedium') : t('riskHigh')
      return h('span', { className: `dsh-disk-pill ${risk}` }, label)
    }

    function Metric({ label, value, tone }) {
      return h('div', { className: 'dsh-disk-metric' },
        h('div', { className: 'dsh-disk-metric-label' }, label),
        h('div', { className: `dsh-disk-metric-value${tone ? ` ${tone}` : ''}` }, value))
    }

    function useObservable(observable) {
      const [value, setValue] = useState(() => observable.getSnapshot())
      useEffect(() => {
        const update = () => setValue(observable.getSnapshot())
        update()
        return observable.subscribe(update)
      }, [observable])
      return value
    }

    function ActionView({ action, t, setAction, onBack, onConfirm, onElevate, onTool, onCopy, onCancelOp, onCloseProcesses }) {
      const rootRef = useRef(null)
      useEffect(() => { rootRef.current?.focus() }, [action?.kind, action?.item?.id])
      if (!action) return null
      const item = action.item
      const elevation = action.elevation === true
      const tool = item.system_tool
      const isTool = action.kind === 'tool'
      const isEmptyBin = action.kind === 'empty-bin'
      const canCancel = action.kind === 'move'
      const title = isTool
        ? t('opTool')
        : isEmptyBin
          ? t('emptyBinTitle')
          : action.kind === 'trash'
            ? t('opTrashTitle')
            : action.kind === 'move'
              ? t('opMoveTitle')
              : action.kind === 'delete'
                ? t('opDeleteTitle')
                : t('opEmptyTitle')
      const desc = isTool
        ? item.action
        : isEmptyBin
          ? t('emptyBinDesc')
          : action.kind === 'trash'
            ? t('opTrashDesc').replace('{path}', item.path)
            : action.kind === 'move'
              ? t('opMoveDesc')
              : action.kind === 'delete'
                ? t('opDeleteDesc')
                : t('opEmptyDesc')
      const buttons = []
      if (action.busy) {
        buttons.push(h('div', { key: 'busy', className: 'dsh-disk-progress' },
          h('span', { className: 'dsh-disk-spinner' }),
          t('running'),
          canCancel
            ? h('button', { className: 'dsh-disk-btn', onClick: onCancelOp }, t('cancel'))
            : h('span', { className: 'dsh-disk-muted' }, t('waitForOp'))))
      } else if (elevation) {
        buttons.push(
          h('div', { key: 'admin', className: 'dsh-disk-admin' },
            h('div', { style: { fontWeight: 600, marginBottom: 4 } }, t('needAdmin')),
            h('div', { className: 'dsh-disk-muted' }, t('needAdminDesc'))),
          h('div', { key: 'actions', className: 'dsh-disk-confirm-actions' },
            h('button', { className: 'dsh-disk-btn ghost', onClick: onBack }, t('back')),
            h('button', { className: 'dsh-disk-btn primary', onClick: onElevate }, t('applyAdmin'))))
      } else if (isTool) {
        const toolButtons = []
        if (tool === 'cleanmgr') {
          toolButtons.push(h('button', { key: 'open', className: 'dsh-disk-btn primary', onClick: () => onTool('cleanmgr') }, t('openCleanmgr')))
        } else if (tool === 'recycle-bin') {
          toolButtons.push(h('button', { key: 'open', className: 'dsh-disk-btn primary', onClick: () => onTool('recycle-bin') }, t('openRecycleBin')))
          toolButtons.push(h('button', { key: 'empty', className: 'dsh-disk-btn danger', onClick: () => setAction({ kind: 'empty-bin', item, confirm: '', busy: false, error: null, elevation: false }) }, t('emptyRecycleBin')))
        } else if (tool === 'system-protection' || tool === 'virtual-memory') {
          toolButtons.push(h('button', { key: 'open', className: 'dsh-disk-btn primary', onClick: () => onTool(tool) }, t('openSettings')))
        } else {
          toolButtons.push(h('button', { key: 'copy', className: 'dsh-disk-btn', onClick: () => onCopy(item.action) }, t('copyCommand')))
        }
        buttons.push(h('div', { key: 'actions', className: 'dsh-disk-confirm-actions' },
          h('button', { className: 'dsh-disk-btn ghost', onClick: onBack }, t('back')), toolButtons))
      } else if (isEmptyBin) {
        buttons.push(
          h('input', { key: 'confirm', className: 'dsh-disk-input', placeholder: t('confirmEmptyBin'), 'aria-label': t('confirmEmptyBin'), value: action.confirm ?? '', onChange: event => setAction(current => current ? { ...current, confirm: event.target.value } : current) }),
          h('div', { key: 'actions', className: 'dsh-disk-confirm-actions' },
            h('button', { className: 'dsh-disk-btn ghost', onClick: onBack }, t('back')),
            h('button', { className: 'dsh-disk-btn danger', disabled: action.confirm !== '清空', onClick: onConfirm }, t('emptyRecycleBin'))))
      } else {
        if (action.kind === 'move') {
          buttons.push(
            h('div', { key: 'target', style: { display: 'flex', gap: 6 } },
              h('input', { className: 'dsh-disk-input', placeholder: t('target'), 'aria-label': t('target'), value: action.target ?? '', onChange: event => setAction(current => current ? { ...current, target: event.target.value } : current) }),
              h('button', { className: 'dsh-disk-btn', onClick: () => onTool('pick-target') }, t('chooseDir'))))
        }
        if (action.kind === 'delete') {
          buttons.push(h('input', { key: 'confirm', className: 'dsh-disk-input', placeholder: t('confirmDelete'), 'aria-label': t('confirmDelete'), value: action.confirm ?? '', onChange: event => setAction(current => current ? { ...current, confirm: event.target.value } : current) }))
        }
        const label = action.kind === 'trash' ? t('opTrash') : action.kind === 'move' ? t('opMove') : action.kind === 'delete' ? t('opDelete') : t('opEmpty')
        const disabled = action.kind === 'delete' ? action.confirm !== '删除' : action.kind === 'move' ? !String(action.target ?? '').trim() : false
        buttons.push(h('div', { key: 'actions', className: 'dsh-disk-confirm-actions' },
          h('button', { className: 'dsh-disk-btn ghost', onClick: onBack }, t('back')),
          action.processes?.length ? h('button', { key: 'close', className: 'dsh-disk-btn danger', onClick: onCloseProcesses }, t('closeProcessesRetry')) : null,
          h('button', { className: `dsh-disk-btn ${action.kind === 'delete' ? 'danger' : 'primary'}`, disabled, onClick: onConfirm }, label)))
      }

      return h('div', {
        className: 'dsh-disk-body',
        ref: rootRef,
        tabIndex: -1,
        onKeyDown: event => { if (event.key === 'Escape') { event.preventDefault(); onBack() } },
      },
        h('div', { className: 'dsh-disk-confirm' },
          h('div', { className: 'dsh-disk-confirm-title' }, title),
          item.path ? h('div', { className: 'dsh-disk-confirm-path' }, item.path) : null,
          item.path && item.bytes ? h('div', { className: 'dsh-disk-muted' }, `${fmtBytes(item.bytes)}${item.tier ? ` · ${item.tier === 'clean' ? t('clean') : item.tier === 'keep' ? t('keep') : t('confirm')}` : ''}`) : null,
          h('div', { className: 'dsh-disk-confirm-note' }, desc),
          action.kind === 'trash' && item.bytes > 5 * 1024 ** 3
            ? h('div', { className: 'dsh-disk-banner warn' }, t('trashLargeWarning'))
            : null,
          action.error ? h('div', { className: 'dsh-disk-banner error' }, action.error) : null,
          action.processes?.length ? h('div', { className: 'dsh-disk-banner warn' },
            h('div', { style: { fontWeight: 600, marginBottom: 4 } }, t('inUseTitle')),
            ...action.processes.map((proc, index) => h('div', { key: index, className: 'dsh-disk-muted' },
              `${proc.name ?? ''}${proc.pid ? ` (PID ${proc.pid})` : ''}${proc.service ? ` · ${t('service')} ${proc.service}` : ''}`)),
            h('div', { style: { marginTop: 4 } }, t('inUseHint'))) : null,
          ...buttons))
    }

    function CompactCommandRow({ node, t }) {
      const text = node?.outcome?.text ?? ''
      const parsed = parseJson(text)
      const isError = node?.outcome?.kind === 'error' || (parsed !== undefined && parsed?.ok === false)
      const message = parsed !== undefined && parsed !== null && typeof parsed === 'object'
        ? String(parsed.message ?? '')
        : String(text ?? '')
      const label = isError ? t('opFailed') : node?.name === 'disk-tool' ? t('systemTool') : node?.name === 'disk-explain' ? t('askAi') : t('opDone')
      return h('div', {
        style: {
          display: 'flex', gap: 6, alignItems: 'baseline', flexWrap: 'wrap',
          fontSize: 12, padding: '2px 0',
          color: isError ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-secondary)',
        },
      }, h('span', { style: { fontWeight: 500 } }, label), message ? h('span', null, message) : null)
    }

    function renderItemActions(item, { t, onAction, onCopy, onExplain, explainingId }) {
      if (!item) return []
      const buttons = []
      if (item.removed === undefined && Array.isArray(item.allowed_ops)) {
        for (const op of item.allowed_ops) {
          const label = op === 'trash' ? t('opTrash') : op === 'move' ? t('opMove') : op === 'delete' ? t('opDelete') : t('opEmpty')
          buttons.push(h('button', {
            key: op,
            className: `dsh-disk-btn${op === 'delete' ? ' danger' : ''}`,
            title: label,
            onClick: event => { event.stopPropagation(); onAction(op, item) },
          }, label))
        }
      }
      if (item.removed === undefined && item.action_kind === 'system-tool') {
        buttons.push(h('button', {
          key: 'tool',
          className: 'dsh-disk-btn',
          title: t('opTool'),
          onClick: event => { event.stopPropagation(); onAction('tool', item) },
        }, t('opTool')))
      }
      buttons.push(h('button', {
        key: 'copy',
        className: 'dsh-disk-btn ghost',
        title: t('copyPath'),
        onClick: event => { event.stopPropagation(); onCopy(item.path) },
      }, t('copyPath')))
      const aiBusy = explainingId === item.id
      buttons.push(h('button', {
        key: 'ai',
        className: 'dsh-disk-btn ghost',
        title: t('askAi'),
        disabled: aiBusy,
        onClick: event => { event.stopPropagation(); onExplain(item) },
      }, aiBusy ? t('aiWorking') : t('askAi')))
      return buttons
    }

    function AiBlock({ item, t }) {
      const ai = item?.ai
      if (!ai?.text) return null
      const meta = [ai.provider, ai.model, ai.at ? fmtDate(ai.at) : ''].filter(Boolean).join(' · ')
      return h('div', { className: 'dsh-disk-ai' },
        h('div', { className: 'dsh-disk-ai-head' },
          h('span', { className: 'dsh-disk-ai-title' }, t('aiExplanation')),
          meta ? h('span', { className: 'dsh-disk-muted' }, meta) : null),
        h('div', { className: 'dsh-disk-ai-text' }, ai.text))
    }

    function baseName(p) {
      return String(p).split(/[\\/]/).filter(Boolean).pop() ?? String(p)
    }

    function insideLine(label, target, t) {
      if (!target) return null
      const dir = String(target.path).slice(0, String(target.path).length - baseName(target.path).length).replace(/[\\/]+$/, '')
      const tail = dir ? ` · ${dir}` : ''
      return h('div', { className: 'dsh-disk-inside', title: target.path },
        `${label}：${baseName(target.path)} · ${fmtBytes(target.bytes)}${tail}`)
    }

    function makePanel(ctx, fallbackT) {
      return function DiskPanel(props) {
        const t = props.t ?? fallbackT
        const sessionId = props.sessionId
        const [report, setReport] = useState(null)
        const [loading, setLoading] = useState(true)
        const [scanning, setScanning] = useState(false)
        const [elapsed, setElapsed] = useState(0)
        const [error, setError] = useState(null)
        const [notice, setNotice] = useState(null)
        const [root, setRoot] = useState(() => localGet(ROOT_KEY) ?? '')
        const [tier, setTier] = useState('all')
        const [query, setQuery] = useState('')
        const [sortDesc, setSortDesc] = useState(true)
        const [expanded, setExpanded] = useState(null)
        const [showRemoved, setShowRemoved] = useState(false)
        const [action, setAction] = useState(null)
        const [explainingId, setExplainingId] = useState(null)
        const scanAbort = useRef(null)
        const opAbort = useRef(null)
        const mountedRef = useRef(true)
        const tRef = useRef(t)
        tRef.current = t

        useEffect(() => {
          mountedRef.current = true
          return () => { mountedRef.current = false }
        }, [])

        const load = useCallback(async (signal) => {
          if (typeof sessionId !== 'string' || sessionId === '') return null
          const res = await ctx.remote.workspaceFiles.read(sessionId, reportPathFor(sessionId), { offset: 1, limit: 5000 }, signal)
          if (res.ok !== true) {
            if (res.error?.code === 'workspace-file/not-found') {
              setReport(null)
              return null
            }
            throw new Error(`${res.error?.code ?? 'read'}：${res.error?.message ?? ''}`)
          }
          const parsed = parseJson(res.value?.text ?? '')
          if (!parsed || parsed.v !== 1) throw new Error(tRef.current('reportCorrupt'))
          setReport(parsed)
          setError(null)
          return parsed
        }, [sessionId])

        useEffect(() => {
          const controller = new AbortController()
          setLoading(true)
          load(controller.signal)
            .catch(e => { if (!isAbort(e) && mountedRef.current) setError(errorText(e)) })
            .finally(() => { if (mountedRef.current) setLoading(false) })
          return () => controller.abort()
        }, [load])

        useEffect(() => {
          const onFocus = () => {
            if (document.visibilityState === 'hidden') return
            if (scanning || action) return
            const controller = new AbortController()
            load(controller.signal).catch(() => {})
          }
          window.addEventListener('focus', onFocus)
          document.addEventListener('visibilitychange', onFocus)
          return () => {
            window.removeEventListener('focus', onFocus)
            document.removeEventListener('visibilitychange', onFocus)
          }
        }, [load, scanning, action])

        useEffect(() => {
          if (!scanning) return
          const started = Date.now()
          const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000)
          return () => clearInterval(timer)
        }, [scanning])

        useEffect(() => () => {
          scanAbort.current?.abort()
          opAbort.current?.abort()
        }, [])

        const refresh = useCallback(async () => {
          const controller = new AbortController()
          setLoading(true)
          try {
            await load(controller.signal)
            setError(null)
            setNotice(t('reportUpdated'))
          } catch (e) {
            if (!isAbort(e)) setError(errorText(e))
          } finally {
            if (mountedRef.current) setLoading(false)
          }
        }, [load, t])

        const startScan = useCallback(async () => {
          if (typeof sessionId !== 'string' || sessionId === '') return
          const controller = new AbortController()
          scanAbort.current = controller
          setScanning(true)
          setElapsed(0)
          setError(null)
          setNotice(null)
          try {
            const line = `/disk-scan ${JSON.stringify({ root, lang: pickLang() })}`
            const res = await ctx.remote.commands.execute(sessionId, line, [], controller.signal)
            if (res.ok !== true) throw new Error(`${res.error?.code ?? 'command'}：${res.error?.message ?? ''}`)
            if (res.value === undefined) throw new Error(t('toolNotReady'))
            if (res.value.result?.kind === 'error') throw new Error(res.value.result.text ?? t('scanFailed'))
            const scanned = await load(controller.signal)
            if (scanned?.root) {
              setRoot(scanned.root)
              localSet(ROOT_KEY, scanned.root)
            } else {
              localSet(ROOT_KEY, root)
            }
            setNotice(t('reportUpdated'))
          } catch (e) {
            if (isAbort(e)) setNotice(t('scanCanceled'))
            else setError(errorText(e))
          } finally {
            if (mountedRef.current) setScanning(false)
            scanAbort.current = null
          }
        }, [ctx, sessionId, root, load, t])

        const runOp = useCallback(async (payload) => {
          if (typeof sessionId !== 'string' || sessionId === '') return
          const controller = new AbortController()
          opAbort.current = controller
          setAction(current => current ? { ...current, busy: true, error: null } : current)
          try {
            const res = await ctx.remote.commands.execute(sessionId, `/disk-op ${JSON.stringify(payload)}`, [], controller.signal)
            const result = normalizeCommandResult(res, t)
            if (result.code === 'ABORTED' || result.code === 'gateway/cancelled') {
              setNotice(t('scanCanceled'))
              setAction(current => current ? { ...current, busy: false } : current)
              return
            }
            if (result.code === 'ELEVATION_REQUIRED') {
              setAction(current => current ? { ...current, busy: false, elevation: true } : current)
              return
            }
            if (result.ok !== true) {
              const failure = new Error(result.message || t('opFailed'))
              failure.code = result.code
              failure.processes = Array.isArray(result.processes) ? result.processes : null
              throw failure
            }
            await load(controller.signal)
            setAction(null)
            setNotice(`${t('opDone')}：${result.message ?? ''}`)
          } catch (e) {
            if (isAbort(e)) {
              setNotice(t('scanCanceled'))
              setAction(current => current ? { ...current, busy: false } : current)
            } else setAction(current => current ? { ...current, busy: false, error: errorText(e), processes: Array.isArray(e.processes) ? e.processes : current.processes } : current)
          } finally {
            opAbort.current = null
          }
        }, [ctx, sessionId, load, t])

        const runTool = useCallback(async (tool, confirmOverride) => {
          if (typeof sessionId !== 'string' || sessionId === '') return
          const drive = (String(report?.root ?? 'C:\\').match(/^[A-Za-z]:/) ?? ['C:'])[0].slice(0, 1).toUpperCase()
          const payload = { tool, drive }
          if (tool === 'empty-recycle-bin') payload.confirm = confirmOverride ?? action?.confirm ?? ''
          const controller = new AbortController()
          opAbort.current = controller
          setAction(current => current ? { ...current, busy: true, error: null } : current)
          try {
            const res = await ctx.remote.commands.execute(sessionId, `/disk-tool ${JSON.stringify(payload)}`, [], controller.signal)
            const result = normalizeCommandResult(res, t)
            if (result.code === 'ABORTED' || result.code === 'gateway/cancelled') {
              setNotice(t('scanCanceled'))
              setAction(current => current ? { ...current, busy: false } : current)
              return
            }
            if (result.ok !== true) {
              const failure = new Error(result.message || t('opFailed'))
              failure.code = result.code
              throw failure
            }
            if (tool === 'empty-recycle-bin') await load(controller.signal)
            setAction(null)
            setNotice(result.message || t('opDone'))
          } catch (e) {
            if (isAbort(e)) {
              setNotice(t('scanCanceled'))
              setAction(current => current ? { ...current, busy: false } : current)
            } else setAction(current => current ? { ...current, busy: false, error: errorText(e) } : current)
          } finally {
            opAbort.current = null
          }
        }, [ctx, sessionId, report, action, load, t])

        const confirmAction = useCallback(() => {
          if (!action || action.busy) return
          if (action.kind === 'empty-bin') { void runTool('empty-recycle-bin', action.confirm); return }
          if (action.kind === 'tool') return
          const payload = { op: action.kind, itemId: action.item.id }
          if (action.kind === 'move') payload.target = action.target
          if (action.kind === 'delete') payload.confirm = action.confirm
          void runOp(payload)
        }, [action, runOp, runTool])

        const elevateAction = useCallback(() => {
          if (!action) return
          const payload = { op: action.kind, itemId: action.item.id, elevate: true }
          if (action.kind === 'move') payload.target = action.target
          if (action.kind === 'delete') payload.confirm = action.confirm
          void runOp(payload)
        }, [action, runOp])

        const pickDir = useCallback(async () => {
          try {
            const picked = await ctx.uiWorkspace.pickDirectory()
            if (picked) setRoot(picked)
          } catch {
            setError(t('pickFailed'))
          }
        }, [ctx, t])

        const pickTarget = useCallback(async () => {
          try {
            const picked = await ctx.uiWorkspace.pickDirectory()
            if (picked) setAction(current => current ? { ...current, target: picked } : current)
          } catch {
            setAction(current => current ? { ...current, error: t('pickFailed') } : current)
          }
        }, [ctx, t])

        const onToolClick = useCallback((tool) => {
          if (tool === 'pick-target') { void pickTarget(); return }
          void runTool(tool)
        }, [pickTarget, runTool])

        const copy = useCallback(async (text) => {
          const ok = await copyText(text)
          setNotice(ok ? t('copied') : t('copyFailed'))
        }, [t])

        const explain = useCallback(async (item) => {
          if (!item || typeof sessionId !== 'string' || sessionId === '') return
          if (explainingId === item.id) return
          setExplainingId(item.id)
          setNotice(t('aiWorking'))
          const controller = new AbortController()
          try {
            const res = await ctx.remote.commands.execute(
              sessionId,
              `/disk-explain ${JSON.stringify({ itemId: item.id, lang: pickLang() })}`,
              [],
              controller.signal,
            )
            const result = normalizeCommandResult(res, t)
            if (result.ok !== true) throw new Error(result.message || t('opFailed'))
            await load(controller.signal)
            setNotice(t('aiDone'))
          } catch (e) {
            setNotice(`${t('opFailed')}：${errorText(e)}`)
          } finally {
            setExplainingId(null)
          }
        }, [ctx, sessionId, load, t, explainingId])

        const onAction = useCallback((kind, item) => {
          setExpanded(null)
          setAction({ kind, item, target: '', confirm: '', busy: false, error: null, elevation: false, processes: null })
        }, [])

        const closeProcesses = useCallback(() => {
          if (!action || !['trash', 'move', 'delete', 'empty'].includes(action.kind)) return
          const payload = { op: 'close-retry', retry: action.kind, itemId: action.item.id }
          if (action.kind === 'move') payload.target = action.target
          if (action.kind === 'delete') payload.confirm = action.confirm
          void runOp(payload)
        }, [action, runOp])

        const queryLower = query.trim().toLowerCase()
        const activeItems = report ? (report.items ?? []).filter(item => item.removed === undefined) : []
        const visibleItems = report
          ? (report.items ?? [])
            .filter(item => showRemoved || item.removed === undefined)
            .filter(item => tier === 'all' || item.tier === tier)
            .filter(item => queryLower === '' || `${item.path}\n${item.category}\n${item.consequence}`.toLowerCase().includes(queryLower))
            .sort((a, b) => sortDesc ? b.bytes - a.bytes : a.bytes - b.bytes)
          : []
        const countFor = (which) => which === 'all' ? activeItems.length : activeItems.filter(item => item.tier === which).length
        const summary = report?.summary ?? {}
        const volume = report?.volume
        const totalBytes = report?.totals?.bytes ?? 0
        const tierBytes = which => which === 'all' ? totalBytes : summary ? summary[`${which}_bytes`] ?? 0 : 0
        const rootLine = h('div', { className: 'dsh-disk-rootline' },
          report
            ? `${t('scanRoot')}：${report.root} · ${fmtDate(report.scanned_at)} · ${t('elapsed')} ${report.elapsed_seconds}s`
            : t('noReport'))
        const scanLabel = h('div', { className: 'dsh-disk-scan-label' }, t('nextScan'))
        const scanBar = h('div', { className: 'dsh-disk-scan' },
          h('input', {
            className: 'dsh-disk-input',
            value: root,
            placeholder: t('rootPlaceholder'),
            disabled: scanning,
            onChange: event => setRoot(event.target.value),
            onKeyDown: event => { if (event.key === 'Enter' && !scanning) void startScan() },
            'aria-label': t('rootPlaceholder'),
          }),
          h('button', { className: 'dsh-disk-btn', onClick: pickDir, disabled: scanning }, t('chooseDir')),
          scanning
            ? h('button', { className: 'dsh-disk-btn', onClick: () => scanAbort.current?.abort() }, t('cancel'))
            : h('button', { className: 'dsh-disk-btn primary', onClick: startScan }, t('start')))

        const banners = []
        if (error) {
          banners.push(h('div', { key: 'err', className: 'dsh-disk-banner error', role: 'alert' },
            h('span', { className: 'dsh-disk-grow' }, error),
            h('button', { className: 'dsh-disk-btn ghost', onClick: () => setError(null) }, t('dismiss'))))
        }
        if (notice) {
          banners.push(h('div', { key: 'notice', className: 'dsh-disk-banner info', role: 'status' },
            h('span', { className: 'dsh-disk-grow' }, notice),
            h('button', { className: 'dsh-disk-btn ghost', onClick: () => setNotice(null) }, t('dismiss'))))
        }
        if (scanning) {
          banners.push(h('div', { key: 'scan', className: 'dsh-disk-progress', role: 'status' },
            h('span', { className: 'dsh-disk-spinner' }),
            `${t('scanning')}… ${elapsed}s`,
            h('span', { className: 'dsh-disk-muted' }, t('scanningHint'))))
        }

        let content
        if (loading && report === null) {
          content = h('div', { className: 'dsh-disk-empty' }, t('loads'))
        } else if (report === null) {
          content = h('div', { className: 'dsh-disk-empty' },
            h('div', { className: 'dsh-disk-empty-title' }, t('noReport')),
            h('div', {}, t('noReportHint')))
        } else {
          const tabs = [
            ['all', t('tierAll'), countFor('all'), null],
            ['clean', t('clean'), countFor('clean'), 'clean'],
            ['confirm', t('confirm'), countFor('confirm'), 'confirm'],
            ['keep', t('keep'), countFor('keep'), 'keep'],
          ]
          const recommendations = (report.recommendations ?? []).map((rec, index) => {
            const item = (report.items ?? []).find(candidate => candidate.id === rec.id)
            return h('div', { key: `${rec.path}-${index}`, className: 'dsh-disk-rec-item' },
              h('div', { className: 'dsh-disk-rec-top' },
                h('span', { className: 'dsh-disk-pill clean' }, `${index + 1}`),
                h(TierPill, { tier: rec.tier, t }),
                rec.needs_confirmation ? h('span', { className: 'dsh-disk-pill confirm' }, t('confirm')) : null,
                h('span', { className: 'dsh-disk-size' }, fmtBytes(rec.bytes))),
              h('div', { className: 'dsh-disk-rec-path' }, rec.path),
              h('div', { className: 'dsh-disk-rec-action' }, rec.action),
              item ? h('div', { className: 'dsh-disk-actions' }, renderItemActions(item, { t, onAction, onCopy: copy, onExplain: explain, explainingId })) : null,
              h(AiBlock, { item, t }))
          })
          const rows = visibleItems.map(item => {
            const isExpanded = expanded === item.id
            const removed = item.removed !== undefined
            const actionButtons = renderItemActions(item, { t, onAction, onCopy: copy, onExplain: explain, explainingId })
            const topChild = item.children?.[0]
            const topFile = item.files?.[0]
            return h('div', { key: item.id, className: `dsh-disk-row${removed ? ' removed' : ''}` },
              h('div', {
                className: 'dsh-disk-row-head',
                role: 'button',
                tabIndex: 0,
                'aria-expanded': isExpanded,
                onClick: () => setExpanded(isExpanded ? null : item.id),
                onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setExpanded(isExpanded ? null : item.id) } },
              },
              h('div', { className: 'dsh-disk-row-top' },
                h(TierPill, { tier: item.tier, t }),
                h(RiskPill, { risk: item.risk, t }),
                removed ? h('span', { className: 'dsh-disk-pill' }, t('removed')) : null,
                h('span', { className: 'dsh-disk-size' }, fmtBytes(item.bytes)),
                h('span', { className: 'dsh-disk-chevron', 'aria-hidden': true }, isExpanded ? '▾' : '▸')),
              h('div', { className: 'dsh-disk-path', title: item.path }, item.path),
              h('div', { className: 'dsh-disk-consequence' }, item.consequence),
              insideLine(t('insideDir'), topChild, t),
              insideLine(t('insideFile'), topFile, t)),
              h(AiBlock, { item, t }),
              isExpanded ? h('div', { className: 'dsh-disk-details' },
                h('div', null,
                  h('div', { className: 'dsh-disk-detail-label' }, t('why')),
                  h('div', { className: 'dsh-disk-detail-text' }, item.why)),
                h('div', null,
                  h('div', { className: 'dsh-disk-detail-label' }, t('action')),
                  h('div', { className: 'dsh-disk-detail-text' }, item.action)),
                item.children?.length ? h('div', null,
                  h('div', { className: 'dsh-disk-detail-label' }, t('largestChildren')),
                  ...item.children.map(child => h('div', { key: child.path, className: 'dsh-disk-subitem' },
                    h('span', { className: 'dsh-disk-path', title: child.path }, child.path),
                    h('span', { className: 'dsh-disk-size' }, fmtBytes(child.bytes)),
                    h('button', { className: 'dsh-disk-btn ghost', onClick: () => void copy(child.path) }, t('copyPath'))))) : null,
                item.files?.length ? h('div', null,
                  h('div', { className: 'dsh-disk-detail-label' }, t('largestFilesInside')),
                  ...item.files.map(file => h('div', { key: file.path, className: 'dsh-disk-subitem' },
                    h('span', { className: 'dsh-disk-path', title: file.path }, file.path),
                    h('span', { className: 'dsh-disk-size' }, fmtBytes(file.bytes)),
                    h('button', { className: 'dsh-disk-btn ghost', onClick: () => void copy(file.path) }, t('copyPath'))))) : null,
                h('div', { className: 'dsh-disk-actions' }, actionButtons)) : null)
          })
          const containers = (report.containers ?? []).map(container => h('div', { key: container.path, className: 'dsh-disk-container' },
            h('div', { className: 'dsh-disk-topfile' },
              h(TierPill, { tier: container.tier, t }),
              h('span', { className: 'dsh-disk-path', title: container.path }, container.path),
              h('span', { className: 'dsh-disk-size' }, fmtBytes(container.bytes)))))
          const topDirs = (report.top_dirs ?? []).map(dir => h('div', { key: dir.path, className: 'dsh-disk-bar-row' },
            h('span', { className: 'dsh-disk-bar-path', title: dir.path }, dir.path),
            h('span', {}, fmtBytes(dir.bytes)),
            h('span', { className: 'dsh-disk-bar-track' }, h('span', { className: 'dsh-disk-bar-fill', style: { width: `${Math.max(2, Math.round((dir.share ?? 0) * 100))}%` } }))))
          const topFiles = (report.top_files ?? []).map(file => h('div', { key: file.path, className: 'dsh-disk-topfile' },
            h('span', { className: 'dsh-disk-pill' }, file.tier === 'keep' ? t('keep') : file.tier === 'clean' ? t('clean') : t('confirm')),
            h('span', { className: 'dsh-disk-path', title: file.path }, file.path),
            h('span', { className: 'dsh-disk-size' }, fmtBytes(file.bytes))))

          content = h(React.Fragment, null,
            h('div', { className: 'dsh-disk-summary-group' },
              h('div', { className: 'dsh-disk-summary-title' }, t('spaceGroup')),
              h('div', { className: 'dsh-disk-summary' },
                h(Metric, { label: t('total'), value: fmtBytes(totalBytes) }),
                volume ? h(Metric, { label: t('volumeTotal'), value: fmtBytes(volume.total_bytes) }) : null,
                volume ? h(Metric, { label: t('free'), value: fmtBytes(volume.free_bytes), tone: 'brand' }) : null)),
            h('div', { className: 'dsh-disk-summary-group' },
              h('div', { className: 'dsh-disk-summary-title' }, t('tierGroup')),
              h('div', { className: 'dsh-disk-summary' },
                h(Metric, { label: t('clean'), value: fmtBytes(summary.clean_bytes), tone: 'clean' }),
                h(Metric, { label: t('confirm'), value: fmtBytes(summary.confirm_bytes), tone: 'confirm' }),
                h(Metric, { label: t('keep'), value: fmtBytes(summary.keep_bytes), tone: 'keep' }))),
            h('div', { className: 'dsh-disk-summary-group' },
              h('div', { className: 'dsh-disk-summary-title' }, t('estimateGroup')),
              h('div', { className: 'dsh-disk-summary' },
                h(Metric, { label: t('reclaimNow'), value: fmtBytes(summary.reclaim_now_bytes), tone: 'brand' }),
                h(Metric, { label: t('reclaimAfter'), value: fmtBytes(summary.reclaim_after_confirm_bytes) }),
                summary.unclassified_bytes > 0 ? h(Metric, { label: t('unclassified'), value: fmtBytes(summary.unclassified_bytes) }) : null,
                summary.freed_bytes > 0 ? h(Metric, { label: t('freed'), value: fmtBytes(summary.freed_bytes), tone: 'clean' }) : null,
                summary.recycled_bytes > 0 ? h(Metric, { label: t('recycled'), value: fmtBytes(summary.recycled_bytes), tone: 'confirm' }) : null)),
            summary.truncated ? h('div', { className: 'dsh-disk-banner warn' },
              t('truncated').replace('{n}', String(summary.items)).replace('{total}', String(summary.items + summary.dropped_items))) : null,
            (report.recommendations ?? []).length > 0 ? h('div', { className: 'dsh-disk-section' },
              h('div', { className: 'dsh-disk-section-title' }, t('recommendations')),
              h('div', { className: 'dsh-disk-rec' }, recommendations)) : null,
            h('div', { className: 'dsh-disk-tabs', role: 'tablist' },
              tabs.map(([key, label, count]) => h('button', {
                key,
                role: 'tab',
                'aria-controls': 'dsh-disk-tabpanel',
                'aria-selected': tier === key,
                className: `dsh-disk-tab${tier === key ? ' active' : ''}`,
                onClick: () => setTier(key),
              }, `${label} ${count}`))),
            h('div', { className: 'dsh-disk-tools' },
              h('input', {
                className: 'dsh-disk-input',
                placeholder: t('search'),
                value: query,
                onChange: event => setQuery(event.target.value),
                'aria-label': t('search'),
              }),
              h('button', { className: 'dsh-disk-btn', onClick: () => setSortDesc(value => !value) }, sortDesc ? t('sortDesc') : t('sortAsc')),
              h('button', { className: 'dsh-disk-btn ghost', onClick: () => setShowRemoved(value => !value) }, showRemoved ? t('hideRemoved') : t('showRemoved'))),
            rows.length > 0 ? h('div', { className: 'dsh-disk-list', id: 'dsh-disk-tabpanel', role: 'tabpanel' }, rows) : h('div', { className: 'dsh-disk-empty' }, t('noItems')),
            containers.length > 0 ? h('div', { className: 'dsh-disk-section' },
              h('div', { className: 'dsh-disk-section-title' }, t('containers')),
              h('div', { className: 'dsh-disk-muted' }, t('containersHint')),
              h('div', { className: 'dsh-disk-list' }, containers)) : null,
            topDirs.length > 0 ? h('div', { className: 'dsh-disk-section' },
              h('div', { className: 'dsh-disk-section-title' }, t('topDirs')),
              h('div', { className: 'dsh-disk-bars' }, topDirs)) : null,
            topFiles.length > 0 ? h('div', { className: 'dsh-disk-section' },
              h('div', { className: 'dsh-disk-section-title' }, t('topFiles')),
              h('div', { className: 'dsh-disk-list' }, topFiles)) : null,
            h('div', { className: 'dsh-disk-footer-info' },
              h('div', {}, `${t('scanTime')}：${fmtDate(report.scanned_at)} · ${t('elapsed')} ${report.elapsed_seconds}s · ${report.totals.files} ${t('files')} · ${report.totals.errors} ${t('errors')}`),
              h('div', {}, `${t('reportPath')}：${reportPathFor(sessionId)}`),
              h('div', { className: 'dsh-disk-footer-actions' },
                h('button', { className: 'dsh-disk-btn', onClick: refresh }, t('refresh')),
                h('button', { className: 'dsh-disk-btn', onClick: () => void copy(markdownFor(report)) }, t('copyReport')),
                h('button', { className: 'dsh-disk-btn ghost', onClick: () => void runTool('recycle-bin') }, t('recycleBin')))))
        }

        return h('div', { className: 'dsh-disk-root' },
          h('style', null, CSS),
          h('div', { className: 'dsh-disk-header' },
            h(DriveIcon, { size: 18 }),
            h('h2', { className: 'dsh-disk-title' }, t('title')),
            h('span', { className: 'dsh-disk-badge' }, t('readOnly')),
            h('span', { className: 'dsh-disk-grow' }),
            h('button', { className: 'dsh-disk-btn ghost', onClick: refresh, disabled: scanning }, t('refresh'))),
          action
            ? h(ActionView, {
              action, t, setAction,
              onBack: () => setAction(null),
              onConfirm: confirmAction,
              onElevate: elevateAction,
              onTool: onToolClick,
              onCopy: copy,
              onCancelOp: () => opAbort.current?.abort(),
              onCloseProcesses: closeProcesses,
            })
            : h(React.Fragment, null, rootLine, scanLabel, scanBar, banners.length > 0 ? h('div', { style: { padding: '0 12px' } }, banners) : null,
              h('div', { className: 'dsh-disk-body' }, content)))
      }
    }

    function makeFooterButton(ctx, fallbackT) {
      return function DiskFooterButton(props) {
        const t = props.t ?? fallbackT
        const wide = props.wide === true
        const mounted = useObservable(ctx.sidebarRight.mounted)
        const enabled = mounted !== undefined
        return h('button', {
          type: 'button',
          className: 'dsh-disk-footer-btn',
          disabled: !enabled,
          title: enabled ? t('openPanel') : t('noSession'),
          'aria-label': t('openPanel'),
          onClick: () => {
            if (!enabled) return
            try { ctx.sidebarRight.openTab(TAB_KIND) } catch { /* no session surface yet */ }
          },
        },
        h(DriveIcon, { size: wide ? 16 : 18 }),
        wide ? h('span', { className: 'dsh-disk-footer-label' }, t('title')) : null)
      }
    }

    function autoOpen(ctx) {
      if (localGet(OP_FLAG) === '1') return
      let timer = null
      let attempts = 0
      const tryOpen = () => {
        if (localGet(OP_FLAG) === '1') return
        if (ctx.sidebarRight.mounted.getSnapshot() === undefined) return
        try {
          ctx.sidebarRight.openTab(TAB_KIND)
          localSet(OP_FLAG, '1')
        } catch {
          if (attempts < 10) {
            attempts += 1
            timer = setTimeout(tryOpen, 300)
          }
        }
      }
      const unsubscribe = ctx.sidebarRight.mounted.subscribe(() => {
        clearTimeout(timer)
        timer = setTimeout(tryOpen, 400)
      })
      timer = setTimeout(tryOpen, 600)
      ctx.effect(() => () => {
        clearTimeout(timer)
        unsubscribe()
      }, 'disk: auto-open cleanup')
    }

    class PanelErrorBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      render() {
        if (this.state.error) {
          return h('div', { className: 'dsh-disk-empty' },
            h('div', { className: 'dsh-disk-empty-title' }, '面板渲染失败 / Panel render failed'),
            h('div', {}, String(this.state.error?.message ?? this.state.error)))
        }
        return this.props.children
      }
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en, ja: en, es: en, fr: en, de: en, ru: en, pt: en }), 'disk: dictionaries')
      ctx.effect(() => {
        const style = document.createElement('style')
        style.setAttribute('data-dsh-disk-footer', '')
        style.textContent = FOOTER_CSS
        document.head.appendChild(style)
        return () => { style.remove() }
      }, 'disk: footer styles')
      const translate = ctx.locale.bind(NS)
      const Panel = makePanel(ctx, translate)
      const Footer = makeFooterButton(ctx, translate)
      const GuardedPanel = props => h(PanelErrorBoundary, null, h(Panel, props))
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_KIND,
        priority: 'extension',
        title: () => translate('title'),
        guide: [{ id: 'main', order: 100, title: () => translate('title'), description: () => translate('guide') }],
      }), 'disk: tab type')
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab', key: TAB_ID, locale: NS,
      }, GuardedPanel))
      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action', id: 'disk-analyzer', order: 100, locale: NS,
      }, Footer))
      ctx.slots.inject('conversation.chat.commandview', function* () {
        for (const key of ['disk-op', 'disk-tool', 'disk-explain']) {
          yield ctx.slots.register({ name: 'conversation.chat.commandview', key, locale: NS }, CompactCommandRow)
        }
      })
      autoOpen(ctx)
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.commands', 'remote.workspaceFiles', 'sidebarRight', 'sidebarRightTabs', 'uiWorkspace'],
      apply,
    }
  },
})
