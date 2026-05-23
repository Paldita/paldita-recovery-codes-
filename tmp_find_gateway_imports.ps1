$root = Join-Path $PWD 'sugar-cube\src\openclaw_gateway'
$files = Get-ChildItem -Path $root -Recurse -Filter *.ts | ForEach-Object { $_.FullName }
$packages = [System.Collections.Generic.HashSet[string]]::new()
$pattern = @'
(?:import|export)\s+(?:[^'"\n]+?)\s*from\s*['"]([^'"\n]*)['"]|import\s*['"]([^'"\n]*)['"]|require\(['"]([^'"\n]*)['"]\)
'@
foreach ($file in $files) {
  $txt = Get-Content -Path $file -Raw
  $matches = [regex]::Matches($txt, $pattern)
  foreach ($m in $matches) {
    $mod = if ($m.Groups[1].Value) { $m.Groups[1].Value } else { $m.Groups[2].Value }
    if (-not [string]::IsNullOrEmpty($mod) -and $mod -notmatch '^[./]' -and $mod -notmatch '^node:') {
      $packages.Add($mod.Split('/')[0]) > $null
    }
  }
}
$packages | Sort-Object | ForEach-Object { Write-Output $_ }
