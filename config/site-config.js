/* ============================================================
   AIR 官网 · 统一下载配置文件
   ------------------------------------------------------------
   所有下载地址与蓝奏云参数统一在此维护：
   - download.version             当前版本号
   - download.filename            安装包文件名
   - download.size                安装包展示大小（如 16.3 MB，页面统一展示为“约 16.3 MB”）
   - download.sizeBytes           安装包实际字节数（用于核对）
   - download.official           官网下载配置（url 支持站内相对路径 files/xxx.exe 或 http(s) 远程地址）
   - download.lanzou             蓝奏云配置（url / password / label / badgePrefix）
   - download.notes              下载提示文案
   修改本文件并刷新页面即可全局生效，无需修改 HTML 或业务脚本。
   ============================================================ */
window.AIR_SITE_CONFIG = {
    schemaVersion: 1,
    download: {
        version: 'v1.0.0',
        filename: 'AIR-Setup-1.0.0.exe',
        size: '17.5 MB',
        sizeBytes: 18373072,
        official: {
            url: 'https://env-00jy77igk5c6.normal.cloudstatic.cn/AffinityBoosterBronze.png?expire_at=1797768921&er_sign=0d92dc73c2b3a666b1c01c17cbf733c6',
            label: '官网下载',
            openInNewTab: true
        },
        lanzou: {
            url: 'https://wwbgx.lanzouw.com/itO3c4kbyh3a',
            password: 'dfmr',
            label: '蓝奏云下载',
            badgePrefix: '密码'
        },
        notes: {
            slowOfficialTip: '官网自带下载速度过慢时，可选择蓝奏云网盘下载作为替代方案。',
            lanzouFallbackTip: '蓝奏云下载为官网下载的备用渠道，安装包内容与官网下载一致；如官网下载速度正常，建议优先使用官网下载。'
        }
    }
};
