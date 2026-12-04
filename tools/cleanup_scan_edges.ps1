# 只清理本汉化工具链拉起的无头 Edge（唯一临时 profile 前缀 pe-scan-）。
# 绝不按镜像名批量结束进程：那会关掉用户自己的浏览器。
# 工具链用的临时 profile 前缀：pe-scan-（面板扫描）/ pe-save-（存档生成）/ pe-import-（导入测试）
$targets = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" |
    Where-Object { $_.CommandLine -match 'pe-(scan|save|import)-' }
if (-not $targets) { Write-Output "nothing to clean"; exit 0 }
foreach ($p in $targets) {
    try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop } catch { }
}
Write-Output ("cleaned " + @($targets).Count + " scan instance(s)")
