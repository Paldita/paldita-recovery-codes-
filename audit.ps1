Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "       ENTERPRISE PRODUCTION READINESS SCANNER      " -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan

$ReportPath = "D:\Global_Codebase_Production_Report.txt"
"=========================================" | Out-File $ReportPath
"   GLOBAL ARCHITECTURE & SECURITY REPORT " | Out-File $ReportPath -Append
"=========================================" | Out-File $ReportPath -Append

# Test 1: Node Ecosystem Audit
Write-Host "`n[1/4] Auditing Node.js Security Foundations..." -ForegroundColor Yellow
"--- NODE AUDIT ---" | Out-File $ReportPath -Append
if (Test-Path "package.json") {
    npm audit --json | Out-File $ReportPath -Append
    Write-Host "-> Node Audit Logged!" -ForegroundColor Green
} else {
    "No package.json found in root." | Out-File $ReportPath -Append
    Write-Host "-> Skipped (package.json not in root)" -ForegroundColor Gray
}

# Test 2: Structural Verification (Checking for Corrupted Type Links)
Write-Host "`n[2/4] Validating Type Compile Linkages..." -ForegroundColor Yellow
"--- TYPESCRIPT INTERFACE VALIDITY ---" | Out-File $ReportPath -Append
$tscResult = npx tsc --noEmit --skipLibCheck 2>&1
$tscResult | Out-File $ReportPath -Append
Write-Host "-> Compilation Map Logged!" -ForegroundColor Green

# Test 3: Detecting Large Binary Clutter (Potential Hidden Malware/Bloat Assets)
Write-Host "`n[3/4] Scanning for Heavy Production Risks (>10MB)..." -ForegroundColor Yellow
"--- HEAVY ASSET CLUTTER DETECTED ---" | Out-File $ReportPath -Append
Get-ChildItem -Recurse -File -Exclude "node_modules",".git","dist" -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 10MB } | Select-Object FullName, @{Name="SizeMB";Expression={[math]::Round($_.Length / 1MB, 2)}} | Out-String | Out-File $ReportPath -Append
Write-Host "-> Heavy Asset Footprint Logged!" -ForegroundColor Green

# Test 4: Finding Cryptographic Loopholes (FIXED SYNTAX)
Write-Host "`n[4/4] Locating Broken Crypto Implementations..." -ForegroundColor Yellow
"--- CRYPTO/HASH WEAKNESS SEARCH ---" | Out-File $ReportPath -Append
Get-ChildItem -Recurse -File -Include *.ts,*.js,*.swift,*.kt -Exclude node_modules,dist -ErrorAction SilentlyContinue | Select-String -Pattern "MD5|SHA1|http://" | Select-Object Path, LineNumber, Line | Out-String | Out-File $ReportPath -Append
Write-Host "-> Security Loopholes Logged!" -ForegroundColor Green

Write-Host "`n====================================================" -ForegroundColor Cyan
Write-Host "COMPLETED: Review your results at: $ReportPath" -ForegroundColor Green
Write-Host "====================================================" -ForegroundColor Cyan
