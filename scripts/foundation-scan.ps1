$ErrorActionPreference = "Continue"

$Timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$ReportRoot = Join-Path "foundation-report" $Timestamp

New-Item -ItemType Directory -Force -Path $ReportRoot | Out-Null

$Extensions = @(
    "*.ts",
    "*.tsx",
    "*.js",
    "*.jsx",
    "*.mjs",
    "*.cjs",
    "*.json",
    "*.yaml",
    "*.yml",
    "*.md",
    "*.sql"
)

$ExcludedPattern = '\\node_modules\\|\\dist\\|\\build\\|\\.git\\|\\.next\\|\\coverage\\|\\out\\|\\vendor\\|\\target\\|\\bin\\|\\obj\\|\\.turbo\\|\\.cache\\|\\.idea\\|\\.vscode\\'

$Files = Get-ChildItem . -Recurse -File -Include $Extensions |
Where-Object {
    $_.FullName -notmatch $ExcludedPattern
}

function Run-Scan {

    param(
        [string]$Title,
        [string]$Output,
        [string[]]$Patterns
    )

    Write-Host ""
    Write-Host "Scanning $Title..."

    $OutputFile = Join-Path $ReportRoot $Output

    "==============================" | Out-File $OutputFile
    $Title | Out-File $OutputFile -Append
    "==============================" | Out-File $OutputFile -Append
    "" | Out-File $OutputFile -Append

    foreach($Pattern in $Patterns){

        $Matches = $Files |
            Select-String -Pattern $Pattern -SimpleMatch

        foreach($Item in $Matches){

            @"
File : $($Item.Path)
Line : $($Item.LineNumber)

$($Item.Line)

------------------------------------------------------------

"@ | Out-File $OutputFile -Append

        }

    }

}

########################################################

Run-Scan `
"TODO / FIXME" `
"01_todo.txt" `
@(
"TODO",
"FIXME",
"HACK",
"XXX",
"BUG"
)

########################################################

Run-Scan `
"Mock / Fake" `
"02_mock.txt" `
@(
"mock",
"Mock",
"fake",
"Fake",
"Dummy",
"jest.mock",
"vi.mock",
"sinon"
)

########################################################

Run-Scan `
"Stub / Placeholder" `
"03_stub.txt" `
@(
"stub",
"Stub",
"NotImplemented",
"Not implemented",
"placeholder",
"throw new Error(""Not implemented"")"
)

########################################################

Run-Scan `
"Fake Returns" `
"04_fake_returns.txt" `
@(
"return true",
"return false",
"return null",
"return undefined",
"return []",
"return {}",
"return 0",
"return """""
)

########################################################

Run-Scan `
"Security Risks" `
"05_security.txt" `
@(
"default-secret",
"changeme",
"admin",
"password",
"verify:false",
"NODE_TLS_REJECT_UNAUTHORIZED",
"JWT_SECRET ||",
"allowAll"
)

########################################################

Run-Scan `
"Development Bypass" `
"06_bypass.txt" `
@(
"temporary",
"disable",
"bypass",
"best effort",
"skip validation",
"skip auth",
"skip security"
)

########################################################

Run-Scan `
"Fake API / Localhost" `
"07_fake_api.txt" `
@(
"https://example.com",
"http://localhost",
"127.0.0.1",
"dummyApi",
"fakeApi"
)

########################################################

Run-Scan `
"Feature Flags" `
"08_feature_flags.txt" `
@(
"FEATURE_FLAG",
"if (false)",
"if(false)",
"if (true)"
)

########################################################

Run-Scan `
"Empty Catch" `
"09_empty_catch.txt" `
@(
"catch {}",
"catch{}"
)

########################################################

Run-Scan `
"Debug Logging" `
"10_debug.txt" `
@(
"console.log",
"debugger",
"printStackTrace",
"System.out.println"
)

########################################################

Run-Scan `
"Deprecated Markers" `
"11_deprecated.txt" `
@(
"deprecated",
"legacy",
"obsolete"
)

########################################################

Write-Host ""
Write-Host "Collecting dependency reports..."

npm ls *> "$ReportRoot\12_dependency_tree.txt"

npm outdated *> "$ReportRoot\13_outdated.txt"

npm audit *> "$ReportRoot\14_npm_audit.txt"

npm audit --json > "$ReportRoot\npm-audit.json"

########################################################

Write-Host ""
Write-Host "Running Trivy..."

trivy fs . `
--scanners vuln,secret,config `
--severity HIGH,CRITICAL `
-f table `
-o "$ReportRoot\15_trivy.txt"

trivy fs . `
--scanners vuln `
-f json `
-o "$ReportRoot\trivy-report.json"

########################################################

Write-Host ""
Write-Host "Generating summary..."

@"

FOUNDATION SCAN COMPLETE

Generated Reports

01 TODO
02 Mock
03 Stub
04 Fake Returns
05 Security
06 Bypass
07 Fake APIs
08 Feature Flags
09 Empty Catch
10 Debug
11 Deprecated
12 Dependency Tree
13 Outdated Packages
14 NPM Audit
15 Trivy

JSON Reports

npm-audit.json
trivy-report.json

Excluded Directories

node_modules
dist
build
.git
.next
coverage
out
vendor
target
bin
obj
.turbo
.cache
.idea
.vscode

Next Manual Review

✓ Replace mocks
✓ Replace stubs
✓ Replace placeholders
✓ Remove bypasses
✓ Fix security findings
✓ Update vulnerable dependencies
✓ Remove debug logging
✓ Complete TODO items
✓ Validate feature flags
✓ Verify production readiness

"@ | Out-File "$ReportRoot\SUMMARY.txt"

Write-Host ""
Write-Host "==========================================="
Write-Host "Foundation Scan Complete"
Write-Host "Reports saved to:"
Write-Host $ReportRoot
Write-Host "==========================================="