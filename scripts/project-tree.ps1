$ErrorActionPreference = "Stop"

$Root = Get-Location

$Timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$ReportDir = "reports"

New-Item -ItemType Directory -Force -Path $ReportDir | Out-Null

$Output = Join-Path $ReportDir "project-tree-$Timestamp.txt"

$ExcludedFolders = @(
    "node_modules",
    ".git",
    "dist",
    "build",
    ".next",
    ".turbo",
    ".cache",
    "coverage",
    "vendor",
    "target",
    "bin",
    "obj",
    ".idea",
    ".vscode"
)

$AllFolders = Get-ChildItem -Path $Root -Directory -Recurse | Where-Object {

    $exclude = $false

    foreach ($folder in $ExcludedFolders) {
        if ($_.FullName -match "\\$folder(\\|$)") {
            $exclude = $true
            break
        }
    }

    -not $exclude
}

"===================================================" | Out-File $Output
"PROJECT STRUCTURE REPORT" | Out-File $Output -Append
"Generated: $(Get-Date)" | Out-File $Output -Append
"Root: $Root" | Out-File $Output -Append
"===================================================" | Out-File $Output -Append
"" | Out-File $Output -Append

$totalFolders = 0
$totalFiles = 0

foreach ($folder in $AllFolders) {

    $relative = $folder.FullName.Replace($Root.Path,"")

    if ([string]::IsNullOrWhiteSpace($relative)) {
        $relative = "\"
    }

    $files = Get-ChildItem $folder.FullName -File

    $count = $files.Count

    $totalFolders++
    $totalFiles += $count

    "===================================================" | Out-File $Output -Append
    "Folder : $relative" | Out-File $Output -Append
    "Files  : $count" | Out-File $Output -Append
    "===================================================" | Out-File $Output -Append

    if ($count -eq 0) {

        "(No files)" | Out-File $Output -Append

    }
    else {

        foreach ($file in $files | Sort-Object Name) {

            $size = [Math]::Round($file.Length/1KB,2)

            " - $($file.Name)    [$size KB]" | Out-File $Output -Append

        }

    }

    "" | Out-File $Output -Append

}

"" | Out-File $Output -Append
"===================================================" | Out-File $Output -Append
"SUMMARY" | Out-File $Output -Append
"===================================================" | Out-File $Output -Append
"Folders : $totalFolders" | Out-File $Output -Append
"Files   : $totalFiles" | Out-File $Output -Append

Write-Host ""
Write-Host "Project tree report created:"
Write-Host $Output