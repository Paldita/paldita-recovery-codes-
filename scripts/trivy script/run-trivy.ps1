$ErrorActionPreference = "Continue"

$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$outputDir = "security-reports\trivy\$timestamp"

New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

Write-Host ""
Write-Host "====================================="
Write-Host " Running Trivy Security Audit"
Write-Host " Output: $outputDir"
Write-Host "====================================="
Write-Host ""

function Run-Trivy {
    param(
        [string]$Title,
        [string]$Command,
        [string]$OutputFile
    )

    Write-Host ""
    Write-Host "========== $Title =========="
    Write-Host ""

    "========== $Title ==========" | Out-File "$outputDir\$OutputFile"

    Invoke-Expression $Command *>> "$outputDir\$OutputFile"

    Write-Host "Saved -> $OutputFile"
}

# ------------------------------------------------------------------
# 1 Repository Scan
# ------------------------------------------------------------------

Run-Trivy `
"Repository Scan" `
"trivy fs ." `
"01_repository_scan.txt"

# ------------------------------------------------------------------
# 2 High + Critical
# ------------------------------------------------------------------

Run-Trivy `
"High Critical Scan" `
"trivy fs . --severity HIGH,CRITICAL" `
"02_high_critical.txt"

# ------------------------------------------------------------------
# 3 Secrets
# ------------------------------------------------------------------

Run-Trivy `
"Secrets Scan" `
"trivy fs . --scanners secret" `
"03_secrets.txt"

# ------------------------------------------------------------------
# 4 Vulnerabilities
# ------------------------------------------------------------------

Run-Trivy `
"Dependency Scan" `
"trivy fs . --scanners vuln" `
"04_dependencies.txt"

# ------------------------------------------------------------------
# 5 Config Scan
# ------------------------------------------------------------------

Run-Trivy `
"Configuration Scan" `
"trivy fs . --scanners config" `
"05_configuration.txt"

# ------------------------------------------------------------------
# 6 Full Production Scan
# ------------------------------------------------------------------

Run-Trivy `
"Production Scan" `
"trivy fs . --scanners vuln,secret,config --severity UNKNOWN,LOW,MEDIUM,HIGH,CRITICAL" `
"06_production_scan.txt"

# ------------------------------------------------------------------
# 7 Table Report
# ------------------------------------------------------------------

Run-Trivy `
"Table Report" `
"trivy fs . -f table" `
"07_table_report.txt"

# ------------------------------------------------------------------
# 8 Critical Gate
# ------------------------------------------------------------------

Run-Trivy `
"Critical Gate" `
"trivy fs . --exit-code 1 --severity CRITICAL" `
"08_critical_gate.txt"

# ------------------------------------------------------------------
# JSON
# ------------------------------------------------------------------

trivy fs . -f json -o "$outputDir\trivy-report.json"

# ------------------------------------------------------------------
# SARIF
# ------------------------------------------------------------------

trivy fs . -f sarif -o "$outputDir\trivy-report.sarif"

# ------------------------------------------------------------------
# Docker Compose (if present)
# ------------------------------------------------------------------

if (Test-Path "docker-compose.yml") {
    Run-Trivy `
    "Docker Compose" `
    "trivy config docker-compose.yml" `
    "09_docker_compose.txt"
}

Write-Host ""
Write-Host "====================================="
Write-Host " Trivy Audit Complete"
Write-Host " Reports saved to:"
Write-Host " $outputDir"
Write-Host "====================================="