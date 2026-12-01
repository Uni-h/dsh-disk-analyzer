/**
 * Data-driven tier rules for the disk analyzer.
 *
 * Each rule carries the user-facing explanation, the risk, and which
 * operations the panel may offer. `classify.js` applies the first matching
 * rule per directory and per large file; the Host commands re-check the
 * stored item's `action_kind`/`allowed_ops` before touching anything.
 */

const CLEAN_OPS = ['trash', 'move', 'delete']
const CONFIRM_OPS = ['trash', 'move']
const NO_OPS = []

const t = (zh, en) => ({ zh, en })

function dirRule(id, test, tier, risk, category, actionKind, allowedOps, systemTool, why, consequence, action) {
  return { id, kind: 'dir', test, tier, risk, category, actionKind, allowedOps, systemTool: systemTool ?? null, why, consequence, action }
}

function fileRule(id, test, tier, risk, category, actionKind, allowedOps, systemTool, why, consequence, action) {
  return { id, kind: 'file', test, tier, risk, category, actionKind, allowedOps, systemTool: systemTool ?? null, why, consequence, action }
}

function ends(segment) {
  const suffix = `\\${segment}`
  return p => p === segment || p.endsWith(suffix)
}

function endsAny(...segments) {
  return p => segments.some(segment => ends(segment)(p))
}

function contains(segment) {
  const needle = `\\${segment}`
  return p => p === segment || p.endsWith(needle) || p.startsWith(`${segment}\\`) || p.includes(`${needle}\\`)
}

function isBrowserCache(p) {
  if (!/\\(google\\chrome|microsoft\\edge|bravesoftware|mozilla\\firefox)\\/.test(p)) return false
  return /\\(cache|code cache|gpucache|dawncache|grshadercache|shadercache|graphitedawncache|service worker\\cachestorage|cache2)$/.test(p)
}

function isBrowserProfile(p) {
  return /\\(google\\chrome|microsoft\\edge|bravesoftware|mozilla\\firefox)\\(user data|profiles)$/.test(p)
}

function isGpuCache(p) {
  return /\\(nvidia\\(dxcache|glcache)|d3dscache|amd\\dxcache|intel\\shadercache)$/.test(p)
}

function isPackageCache(p) {
  return /\\(\.npm|npm-cache|pnpm-store|yarn\\cache|appdata\\local\\pnpm|appdata\\local\\yarn\\cache|pip\\cache|appdata\\local\\pip\\cache|\.cargo\\registry|go\\pkg\\mod|\.gradle\\caches|\.m2\\repository|appdata\\local\\nuget\\v3-cache|appdata\\local\\temp\\chocolatey)$/.test(p)
}

export const DIR_RULES = [
  dirRule('windows-upgrade-bt', contains('$windows.~bt'), 'clean', 'low', 'Windows 升级残留', 'system-tool', NO_OPS, 'cleanmgr',
    t('Windows 升级/安装留下的临时系统文件', 'Temporary system files left by a Windows upgrade or setup'),
    t('当前系统不受影响；下次升级需要重新下载。请用「磁盘清理 → 以前的 Windows 安装 / 临时 Windows 安装文件」删除。', 'Current Windows keeps working; a future upgrade would download again. Use Disk Cleanup to remove it.'),
    t('打开磁盘清理，勾选「以前的 Windows 安装」或「临时 Windows 安装文件」', 'Open Disk Cleanup and select previous or temporary Windows installation files')),
  dirRule('windows-upgrade-ws', contains('$windows.~ws'), 'clean', 'low', 'Windows 升级残留', 'system-tool', NO_OPS, 'cleanmgr',
    t('Windows 升级过程中的工作副本', 'Working copy left by a Windows upgrade'),
    t('不影响当前系统；用磁盘清理删除最稳妥。', 'Current Windows keeps working; Disk Cleanup is the safe removal path.'),
    t('打开磁盘清理处理', 'Open Disk Cleanup')),
  dirRule('windows-old', ends('windows.old'), 'clean', 'low', '旧 Windows 安装', 'system-tool', NO_OPS, 'cleanmgr',
    t('旧版 Windows 的完整备份', 'A full copy of the previous Windows installation'),
    t('删除后无法回退到旧版 Windows；当前文件和程序不受影响。请用磁盘清理删除。', 'You lose the ability to roll back to the previous Windows; current files are unaffected. Use Disk Cleanup.'),
    t('打开磁盘清理，勾选「以前的 Windows 安装」', 'Open Disk Cleanup and select previous Windows installations')),
  dirRule('winsxs', ends('windows\\winsxs'), 'keep', 'high', 'Windows 组件存储', 'system-tool', NO_OPS, 'dism',
    t('系统组件和更新备份，由 Windows 维护', 'System component and update backups maintained by Windows'),
    t('手删会导致系统更新、修复和部分程序失败，且无法简单恢复。只能用 DISM 清理。', 'Manual deletion breaks updates, repair, and some apps. Only DISM may clean it.'),
    t('复制命令：DISM /Online /Cleanup-Image /StartComponentCleanup（管理员）', 'Copy: DISM /Online /Cleanup-Image /StartComponentCleanup (admin)')),
  dirRule('recycle-bin', ends('$recycle.bin'), 'clean', 'low', '回收站', 'system-tool', NO_OPS, 'recycle-bin',
    t('已删除文件暂存在这里，仍占用磁盘', 'Deleted files are held here and still use disk space'),
    t('清空后无法恢复；请先确认没有误删的文件。', 'Emptying is irreversible; check for accidentally deleted files first.'),
    t('打开回收站检查，或清空回收站', 'Open the Recycle Bin to review, or empty it')),
  dirRule('system-volume', ends('system volume information'), 'keep', 'high', '系统还原/卷影副本', 'system-tool', NO_OPS, 'system-protection',
    t('系统还原点、卷影副本和索引数据', 'Restore points, shadow copies, and indexing data'),
    t('删除会失去系统还原和部分备份能力，可能导致恢复失败。', 'Deleting removes restore points and can break recovery.'),
    t('打开系统保护，在图形界面里调整还原点', 'Open System Protection and manage restore points there')),
  dirRule('windows-update-download', ends('softwaredistribution\\download'), 'clean', 'low', 'Windows 更新缓存', 'system-tool', NO_OPS, 'cleanmgr',
    t('Windows Update 下载的更新包', 'Update packages downloaded by Windows Update'),
    t('删除后更新可能需要重新下载；更新服务正在使用时不建议强删。', 'Updates may download again; avoid forcing deletion while the update service is using it.'),
    t('打开磁盘清理，勾选「Windows 更新清理」', 'Open Disk Cleanup and select Windows Update Cleanup')),
  dirRule('delivery-optimization', ends('deliveryoptimization'), 'clean', 'low', '传递优化缓存', 'file-op', CLEAN_OPS, null,
    t('Windows 更新/应用商店的 P2P 分发缓存', 'Peer-to-peer delivery cache for Windows Update and Store'),
    t('删除后需要时会重新缓存，不影响已安装内容。', 'It caches again when needed; installed content is unaffected.'),
    t('可移到回收站或直接删除', 'Move to the Recycle Bin or delete')),
  dirRule('windows-temp', ends('windows\\temp'), 'clean', 'low', 'Windows 临时文件', 'system-tool', NO_OPS, 'cleanmgr',
    t('Windows 和安装程序使用的临时目录', 'Temporary directory used by Windows and installers'),
    t('个别正在安装/更新的程序可能需要重试；用磁盘清理最稳。', 'An installer in progress may need a retry; Disk Cleanup is safest.'),
    t('打开磁盘清理，勾选临时文件', 'Open Disk Cleanup and select temporary files')),
  dirRule('temp', endsAny('temp', 'tmp'), 'clean', 'low', '临时文件', 'file-op', ['empty'], null,
    t('程序运行时产生的临时文件', 'Temporary files produced by running programs'),
    t('正在使用的文件会被跳过；清空后个别安装/更新可能需要重试。', 'Files in use are skipped; an installer or update may need a retry.'),
    t('清空目录内容（保留目录本身）', 'Empty the directory contents, keeping the directory')),
  dirRule('browser-cache', isBrowserCache, 'clean', 'low', '浏览器缓存', 'file-op', CLEAN_OPS, null,
    t('网页、图片和脚本的本地缓存', 'Local cache of pages, images, and scripts'),
    t('删除后首次打开网页会变慢并重新下载；书签、密码、扩展不受影响。', 'Sites load slower once and re-download; bookmarks, passwords, and extensions are unaffected.'),
    t('可移到回收站或直接删除', 'Move to the Recycle Bin or delete')),
  dirRule('browser-profile', isBrowserProfile, 'confirm', 'medium', '浏览器配置', 'file-op', CONFIRM_OPS, null,
    t('书签、密码、历史、扩展和登录状态', 'Bookmarks, passwords, history, extensions, and sessions'),
    t('删除会丢失浏览器配置和登录状态，且通常无法恢复；先导出/备份。', 'Deleting loses the browser profile and sign-ins; back it up first.'),
    t('先备份，或移到其他盘；不要直接删', 'Back up, or move it to another drive; do not delete')),
  dirRule('gpu-cache', isGpuCache, 'clean', 'low', '显卡着色器缓存', 'file-op', CLEAN_OPS, null,
    t('显卡驱动的着色器编译缓存', 'Shader compilation cache kept by the GPU driver'),
    t('删除后游戏/应用首次启动会重新编译，可能短暂卡顿，不会丢数据。', 'Games and apps recompile on first launch and may stutter briefly; no data is lost.'),
    t('可移到回收站或直接删除', 'Move to the Recycle Bin or delete')),
  dirRule('package-cache', isPackageCache, 'clean', 'low', '包管理器缓存', 'file-op', CLEAN_OPS, null,
    t('npm/pnpm/yarn/pip/cargo 等下载缓存', 'Download caches for npm, pnpm, yarn, pip, cargo, and similar tools'),
    t('下次安装依赖会重新下载，变慢但不丢项目数据。', 'The next install re-downloads and is slower; project data is unaffected.'),
    t('可移到回收站或直接删除；也可用对应包管理器自带的 prune', 'Move to the Recycle Bin or delete; the package manager may also offer prune')),
  dirRule('crash-dumps', p => /\\(crashdumps|wer|minidump)$/.test(p), 'clean', 'low', '崩溃转储', 'file-op', CLEAN_OPS, null,
    t('程序崩溃时生成的内存转储和报告', 'Crash dumps and reports written when programs fail'),
    t('删除后无法再分析旧崩溃；一般不影响正常使用。', 'Old crashes can no longer be analyzed; normal use is unaffected.'),
    t('可移到回收站或直接删除', 'Move to the Recycle Bin or delete')),
  dirRule('node-modules', ends('node_modules'), 'confirm', 'medium', 'Node.js 依赖', 'file-op', CONFIRM_OPS, null,
    t('项目安装的 npm/pnpm 依赖', 'Installed npm/pnpm dependencies for a project'),
    t('删除后需要重新 install；不会丢源码，但离线/私有依赖可能装不回来。', 'You must reinstall; source is safe, but offline or private packages may not be recoverable.'),
    t('确认项目可以重装依赖后再移到回收站/其他盘', 'Confirm the project can reinstall, then move it to the Recycle Bin or another drive')),
  dirRule('python-venv', p => /\\(\.venv|venv|__pycache__|\.conda)$/.test(p), 'confirm', 'medium', 'Python 环境', 'file-op', CONFIRM_OPS, null,
    t('Python 虚拟环境/字节码缓存', 'Python virtual environment or bytecode cache'),
    t('删除后需要重建环境并重装依赖；源码不受影响。', 'Rebuild the environment and reinstall dependencies; source is unaffected.'),
    t('确认可重建后再移到回收站/其他盘', 'Confirm it can be rebuilt, then move it to the Recycle Bin or another drive')),
  dirRule('rust-target', p => /\\target\\(debug|release)$/.test(p), 'confirm', 'medium', 'Rust 构建产物', 'file-op', CONFIRM_OPS, null,
    t('cargo 构建生成的中间产物', 'Intermediate artifacts produced by cargo builds'),
    t('删除后需要重新编译；源码和配置不受影响。', 'A rebuild is required; source and configuration are unaffected.'),
    t('确认可重新构建后再移到回收站/其他盘', 'Confirm a rebuild is acceptable, then move it to the Recycle Bin or another drive')),
  dirRule('docker-wsl', p => /\\(docker\\wsl|wsl|packages\\local-bulk)$/.test(p), 'confirm', 'medium', 'Docker/WSL 数据', 'file-op', CONFIRM_OPS, null,
    t('Docker 镜像、容器或 WSL 发行版磁盘', 'Docker images, containers, or WSL distribution disks'),
    t('删除会丢失容器/发行版内数据；先导出或迁移。', 'Deleting loses containers or distribution data; export or migrate first.'),
    t('先导出/迁移，再移到回收站或其他盘', 'Export or migrate first, then move it to the Recycle Bin or another drive')),
  dirRule('game-library', p => /\\(steam\\steamapps|steamlibrary|epic games|battle\.net|wegameapps|riot games)$/.test(p), 'confirm', 'medium', '游戏库', 'file-op', CONFIRM_OPS, null,
    t('游戏本体、更新和资源包', 'Game installs, updates, and asset packs'),
    t('删除后需要重新下载；存档可能在别处，先确认。', 'Re-download required; saves may live elsewhere, check first.'),
    t('可整库迁到其他盘，或确认后移到回收站', 'Move the library to another drive, or recycle it after confirming')),
  dirRule('downloads', ends('downloads'), 'confirm', 'medium', '下载目录', 'file-op', CONFIRM_OPS, null,
    t('浏览器和应用的下载内容', 'Downloads from browsers and applications'),
    t('可能包含安装包、素材和重要文件；删除不可恢复（回收站除外）。', 'May contain installers, assets, and important files; deletion is irreversible outside the Recycle Bin.'),
    t('逐项确认；需要的先移动/备份', 'Review item by item; move or back up what you need')),
  dirRule('desktop', ends('desktop'), 'confirm', 'medium', '桌面', 'file-op', CONFIRM_OPS, null,
    t('桌面上的个人文件', 'Personal files on the Desktop'),
    t('通常是个人资料，删除不可恢复；先备份或移动。', 'Usually personal data; deletion is irreversible. Back up or move first.'),
    t('逐项确认；需要的先移动/备份', 'Review item by item; move or back up what you need')),
  dirRule('documents', ends('documents'), 'confirm', 'medium', '文档', 'file-op', CONFIRM_OPS, null,
    t('个人文档和项目资料', 'Personal documents and project material'),
    t('通常是个人资料，删除不可恢复；先备份或移动。', 'Usually personal data; deletion is irreversible. Back up or move first.'),
    t('逐项确认；需要的先移动/备份', 'Review item by item; move or back up what you need')),
  dirRule('media-library', p => /\\(videos|pictures|music)$/.test(p), 'confirm', 'medium', '照片/视频/音乐', 'file-op', CONFIRM_OPS, null,
    t('个人照片、视频或音乐', 'Personal photos, videos, or music'),
    t('通常是不可再生的个人资料；删除不可恢复。', 'Usually irreplaceable personal data; deletion is irreversible.'),
    t('先备份或迁到其他盘', 'Back up or move to another drive')),
  dirRule('git', ends('.git'), 'keep', 'high', 'Git 版本库', 'none', NO_OPS, null,
    t('项目的版本历史和对象库', 'Project version history and object store'),
    t('删除会丢失全部提交历史和分支，通常无法恢复。', 'Deleting loses all commits and branches, usually irrecoverably.'),
    t('不要手删；用 git 命令管理', 'Do not delete manually; use git commands')),
  dirRule('ssh-keys', p => /\\(\.ssh|\.gnupg)$/.test(p), 'keep', 'high', '密钥', 'none', NO_OPS, null,
    t('SSH/GPG 私钥和配置', 'SSH/GPG private keys and configuration'),
    t('删除后无法再登录对应服务器或解密文件，且无法从本机恢复。', 'You lose access to servers or encrypted files; cannot be recovered locally.'),
    t('不要动；先备份并设置权限', 'Leave it alone; back up and set permissions')),
  dirRule('program-files', p => /^[a-z]:\\program files( \(x86\))?$/.test(p), 'keep', 'high', '已安装程序', 'none', NO_OPS, null,
    t('已安装的应用程序本体', 'Installed application files'),
    t('手删会导致程序损坏、卸载/更新失败；请用设置里的卸载。', 'Manual deletion breaks apps, uninstall, and updates; use Settings to uninstall.'),
    t('用设置 → 应用 → 卸载', 'Use Settings → Apps to uninstall')),
  dirRule('programdata', p => /^[a-z]:\\programdata$/.test(p), 'keep', 'high', '程序公共数据', 'none', NO_OPS, null,
    t('应用程序共享的数据和配置', 'Shared application data and configuration'),
    t('手删可能导致应用/服务异常；请按具体应用处理。', 'Manual deletion can break apps and services; handle per application.'),
    t('不要整体删除；按具体应用处理', 'Do not delete as a whole; handle per application')),
  dirRule('windows-root', p => /^[a-z]:\\windows$/.test(p), 'keep', 'high', 'Windows 系统', 'none', NO_OPS, null,
    t('Windows 系统文件和组件', 'Windows system files and components'),
    t('手删会导致系统无法启动或更新失败。', 'Manual deletion can prevent Windows from booting or updating.'),
    t('不要手删；用系统工具（磁盘清理/DISM）', 'Do not delete manually; use Disk Cleanup or DISM')),
  dirRule('users-root', p => /^[a-z]:\\users$/.test(p), 'keep', 'high', '用户目录', 'none', NO_OPS, null,
    t('所有用户的个人目录', 'Personal folders for every user'),
    t('包含个人数据和其他用户配置，整体删除不可恢复。', 'Contains personal data and other users’ profiles; deleting it is irreversible.'),
    t('不要整体删除；按里面的具体目录处理', 'Do not delete as a whole; handle the folders inside')),
]

export const FILE_RULES = [
  fileRule('pagefile', p => /(^|\\)pagefile\.sys$/.test(p), 'keep', 'high', '虚拟内存页面文件', 'system-tool', NO_OPS, 'virtual-memory',
    t('Windows 的虚拟内存页面文件', 'Windows virtual-memory page file'),
    t('删除/关闭会降低多任务稳定性，可能导致程序崩溃；应在系统设置里调整。', 'Removing it hurts stability and can crash apps; change it in system settings.'),
    t('打开虚拟内存设置', 'Open virtual memory settings')),
  fileRule('hiberfil', p => /(^|\\)hiberfil\.sys$/.test(p), 'keep', 'high', '休眠文件', 'system-tool', NO_OPS, 'powercfg',
    t('Windows 休眠/快速启动使用的文件', 'File used by hibernation and fast startup'),
    t('关闭休眠可释放它，但会失去休眠和快速启动；只能通过系统命令调整。', 'Disabling hibernation frees it but removes hibernation and fast startup; use the system command.'),
    t('复制命令：powercfg /h off（管理员）', 'Copy: powercfg /h off (admin)')),
  fileRule('swapfile', p => /(^|\\)swapfile\.sys$/.test(p), 'keep', 'high', '交换文件', 'system-tool', NO_OPS, 'virtual-memory',
    t('Windows 的交换文件', 'Windows swap file'),
    t('删除会影响系统稳定性；应在系统设置里调整。', 'Removing it affects stability; change it in system settings.'),
    t('打开虚拟内存设置', 'Open virtual memory settings')),
  fileRule('game-pak', p => /\.(pak|ucas|upak|utoc)$/.test(p), 'keep', 'high', '游戏资源包', 'none', NO_OPS, null,
    t('游戏本体资源包', 'Game asset package'),
    t('删除会导致游戏无法运行或需要完整重下。', 'Deleting breaks the game or forces a full re-download.'),
    t('不要手删；用游戏平台卸载/移动', 'Do not delete manually; use the game launcher to uninstall or move')),
  fileRule('database', p => /\.(db|sqlite|sqlite3|mdb|accdb|pst|ost)$/.test(p), 'keep', 'high', '数据库/邮件库', 'none', NO_OPS, null,
    t('数据库或邮件存储文件', 'Database or mail store file'),
    t('删除会丢失数据且通常无法恢复；先导出/备份。', 'Deleting loses data and is usually irreversible; export or back up first.'),
    t('先备份；用对应应用导出', 'Back up first; export through the owning application')),
  fileRule('video', p => /\.(mp4|mov|mkv|avi|wmv|flv|webm|m4v)$/.test(p), 'confirm', 'medium', '视频', 'file-op', CONFIRM_OPS, null,
    t('视频文件，通常不可再生', 'Video file, usually not reproducible'),
    t('删除不可恢复；先确认是否已备份或迁到其他盘。', 'Deletion is irreversible; confirm it is backed up or moved first.'),
    t('先备份或迁到其他盘', 'Back up or move to another drive')),
  fileRule('image', p => /\.(jpg|jpeg|png|raw|psd|ai|tif|tiff|heic)$/.test(p), 'confirm', 'medium', '图片/设计源文件', 'file-op', CONFIRM_OPS, null,
    t('图片或设计源文件', 'Image or design source file'),
    t('删除可能丢失原始素材；先确认备份。', 'Deletion can lose original assets; confirm a backup first.'),
    t('先备份或迁到其他盘', 'Back up or move to another drive')),
  fileRule('archive', p => /\.(zip|7z|rar|tar|gz|iso|img)$/.test(p), 'confirm', 'medium', '压缩包/镜像', 'file-op', CONFIRM_OPS, null,
    t('压缩包或磁盘镜像', 'Archive or disk image'),
    t('可能是安装包/备份；删除后需重新下载或重建。', 'May be an installer or backup; re-download or rebuild if needed.'),
    t('确认用途后再移到回收站/其他盘', 'Confirm its purpose, then move it to the Recycle Bin or another drive')),
  fileRule('vm-image', p => /\.(vhd|vhdx|vmdk|vdi|qcow2)$/.test(p), 'confirm', 'medium', '虚拟机磁盘', 'file-op', CONFIRM_OPS, null,
    t('虚拟机磁盘镜像', 'Virtual machine disk image'),
    t('删除会丢失整台虚拟机数据；先导出/迁移。', 'Deleting loses the whole VM; export or migrate first.'),
    t('先导出/迁移，再移到其他盘', 'Export or migrate first, then move it to another drive')),
  fileRule('log', p => /\.log$/.test(p), 'clean', 'low', '日志文件', 'file-op', CLEAN_OPS, null,
    t('应用或系统日志', 'Application or system log'),
    t('删除后无法再排查旧问题；一般不影响使用。', 'Old issues can no longer be investigated; normal use is unaffected.'),
    t('可移到回收站或直接删除', 'Move to the Recycle Bin or delete')),
  fileRule('tmp', p => /\.tmp$/.test(p), 'clean', 'low', '临时文件', 'file-op', CLEAN_OPS, null,
    t('程序临时文件', 'Temporary program file'),
    t('删除后个别程序可能需要重试；一般无影响。', 'A program may need a retry; normally harmless.'),
    t('可移到回收站或直接删除', 'Move to the Recycle Bin or delete')),
  fileRule('dump', p => /\.dmp$/.test(p), 'clean', 'low', '崩溃转储', 'file-op', CLEAN_OPS, null,
    t('崩溃转储文件', 'Crash dump file'),
    t('删除后无法再分析该次崩溃；一般无影响。', 'That crash can no longer be analyzed; normally harmless.'),
    t('可移到回收站或直接删除', 'Move to the Recycle Bin or delete')),
  fileRule('installer', p => /\.(msi|msix|appx)$/.test(p), 'confirm', 'medium', '安装包', 'file-op', CONFIRM_OPS, null,
    t('安装包', 'Installer package'),
    t('删除后需要重新下载才能安装/修复。', 'Re-download is required to install or repair.'),
    t('确认已安装/不再需要后再处理', 'Confirm it is installed or no longer needed')),
]

export function matchDirRule(p) {
  for (const rule of DIR_RULES) {
    if (rule.test(p)) return rule
  }
  return undefined
}

export function matchFileRule(p) {
  for (const rule of FILE_RULES) {
    if (rule.test(p)) return rule
  }
  return undefined
}

export const TIER_LABELS = {
  clean: { zh: '可清理', en: 'Safe to clean' },
  confirm: { zh: '需确认', en: 'Needs confirmation' },
  keep: { zh: '别乱动', en: "Don't touch" },
}

export const RISK_LABELS = {
  low: { zh: '低', en: 'Low' },
  medium: { zh: '中', en: 'Medium' },
  high: { zh: '高', en: 'High' },
}
