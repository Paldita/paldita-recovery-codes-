$ErrorActionPreference = "Continue"

$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$reportDir = "dependency-reports\$timestamp"

New-Item -ItemType Directory -Force -Path $reportDir | Out-Null

function Run-Step {
    param(
        [string]$Title,
        [string]$Command,
        [string]$Output
    )

    Write-Host ""
    Write-Host "==========================================="
    Write-Host $Title
    Write-Host "==========================================="

    "===== $Title =====" | Out-File "$reportDir\$Output"

    cmd /c $Command *>> "$reportDir\$Output"
}

# ----------------------------------------------------------
# Environment
# ----------------------------------------------------------

Run-Step "Node Version" "node -v" "00_node_version.txt"
Run-Step "NPM Version" "npm -v" "01_npm_version.txt"

# ----------------------------------------------------------
# Outdated Packages
# ----------------------------------------------------------

Run-Step "Outdated Packages" "npm outdated" "02_outdated.txt"

# ----------------------------------------------------------
# Audit
# ----------------------------------------------------------

Run-Step "NPM Audit" "npm audit" "03_npm_audit.txt"

cmd /c "npm audit --json > `"$reportDir\npm-audit.json`""

# ----------------------------------------------------------
# Install npm-check-updates (if missing)
# ----------------------------------------------------------

Run-Step "Installing npm-check-updates" "npm install -g npm-check-updates" "04_install_ncu.txt"

Run-Step "Latest Package Report" "ncu" "05_latest_versions.txt"

# ----------------------------------------------------------
# Safe Update
# ----------------------------------------------------------

Run-Step "Safe Dependency Update" "npm update" "06_safe_update.txt"

# ----------------------------------------------------------
# Automatic Audit Fix
# ----------------------------------------------------------

Run-Step "Audit Fix" "npm audit fix" "07_audit_fix.txt"

# ----------------------------------------------------------
# Type Check
# ----------------------------------------------------------

Run-Step "Type Check" "npm run type-check" "08_typecheck.txt"

# ----------------------------------------------------------
# Build
# ----------------------------------------------------------

Run-Step "Build" "npm run build" "09_build.txt"

# ----------------------------------------------------------
# Tests
# ----------------------------------------------------------

Run-Step "Tests" "npm test" "10_tests.txt"

# ----------------------------------------------------------
# Trivy Scan
# ----------------------------------------------------------

Run-Step "Trivy Vulnerability Scan" "trivy fs . --scanners vuln" "11_trivy.txt"

cmd /c "trivy fs . --scanners vuln -f json -o `"$reportDir\trivy-report.json`""

# ----------------------------------------------------------
# Dependency Tree
# ----------------------------------------------------------

Run-Step "Dependency Tree" "npm ls" "12_dependency_tree.txt"

# ----------------------------------------------------------
# Summary
# ----------------------------------------------------------

@"
Dependency Maintenance Finished

Time:
$timestamp

Reports:
00_node_version.txt
01_npm_version.txt
02_outdated.txt
03_npm_audit.txt
npm-audit.json
04_install_ncu.txt
05_latest_versions.txt
06_safe_update.txt
07_audit_fix.txt
08_typecheck.txt
09_build.txt
10_tests.txt
11_trivy.txt
trivy-report.json
12_dependency_tree.txt

Review:
- High/Critical vulnerabilities
- Packages needing major upgrades
- Build failures
- Test failures
- TypeScript errors

DO NOT automatically run:
ncu -u
npm audit fix --force

Review major version upgrades manually.
"@ | Out-File "$reportDir\SUMMARY.txt"

Write-Host ""
Write-Host "========================================="
Write-Host " Dependency Maintenance Complete"
Write-Host " Reports saved to:"
Write-Host " $reportDir"
Write-Host "========================================="