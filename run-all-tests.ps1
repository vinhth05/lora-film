param(
    [switch] $BackendOnly,

    [string] $NotificationTemplateRemoteUri = 'https://github.com/vinhth05/temple-mail.git'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Continue'

$modules = @(
    'api-gateway',
    'eureka-server',
    'server\analytics-service',
    'server\auth-service',
    'server\booking-service',
    'server\movie-service',
    'server\notification-service',
    'server\payment-service',
    'server\promotion-service',
    'server\score-service',
    'server\user-service'
)

function Find-Java21Home {
    $candidates = [System.Collections.Generic.List[string]]::new()

    if (-not [string]::IsNullOrWhiteSpace($env:JAVA_HOME)) {
        $candidates.Add($env:JAVA_HOME)
    }

    $searchRoots = @()
    if (-not [string]::IsNullOrWhiteSpace($env:ProgramFiles)) {
        $searchRoots += (Join-Path $env:ProgramFiles 'Java')
        $searchRoots += (Join-Path $env:ProgramFiles 'Eclipse Adoptium')
    }

    foreach ($searchRoot in $searchRoots) {
        if (Test-Path -LiteralPath $searchRoot) {
            Get-ChildItem -LiteralPath $searchRoot -Directory -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -match '(?i)(jdk|temurin)[-_]?21' } |
                Sort-Object Name -Descending |
                ForEach-Object { $candidates.Add($_.FullName) }
        }
    }

    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        $javaExecutable = Join-Path $candidate 'bin\java.exe'
        if (-not (Test-Path -LiteralPath $javaExecutable)) {
            continue
        }

        $versionText = (& $javaExecutable -version 2>&1 | Out-String)
        if ($versionText -match 'version\s+"21(?:\.|\")') {
            return (Resolve-Path -LiteralPath $candidate).Path
        }
    }

    throw 'Khong tim thay JDK 21. Hay cai JDK 21 hoac dat bien JAVA_HOME tro den JDK 21.'
}

function Read-SurefireResult {
    param(
        [Parameter(Mandatory = $true)]
        [string] $Module,

        [Parameter(Mandatory = $true)]
        [int] $ExitCode,

        [Parameter(Mandatory = $true)]
        [double] $WallSeconds
    )

    $reportDirectory = Join-Path $Module 'target\surefire-reports'
    $reportFiles = @(
        Get-ChildItem -LiteralPath $reportDirectory -Filter 'TEST-*.xml' -ErrorAction SilentlyContinue
    )

    $tests = 0
    $failures = 0
    $errors = 0
    $skipped = 0

    foreach ($reportFile in $reportFiles) {
        try {
            [xml] $report = Get-Content -LiteralPath $reportFile.FullName -Raw
            $tests += [int] $report.testsuite.tests
            $failures += [int] $report.testsuite.failures
            $errors += [int] $report.testsuite.errors
            $skipped += [int] $report.testsuite.skipped
        }
        catch {
            Write-Warning "Khong doc duoc report: $($reportFile.FullName)"
        }
    }

    $status = 'PASS'
    if ($ExitCode -ne 0 -or $failures -gt 0 -or $errors -gt 0 -or $reportFiles.Count -eq 0) {
        $status = 'FAIL'
    }
    elseif ($skipped -gt 0) {
        $status = 'PASS_WITH_SKIPS'
    }

    [pscustomobject] @{
        Module          = $Module.Replace('\', '/')
        Suites          = $reportFiles.Count
        Tests           = $tests
        Passed          = $tests - $failures - $errors - $skipped
        Failures        = $failures
        Errors          = $errors
        Skipped         = $skipped
        DurationSeconds = [math]::Round($WallSeconds, 2)
        Status          = $status
        ExitCode        = $ExitCode
    }
}

function New-FailedResult {
    param(
        [Parameter(Mandatory = $true)]
        [string] $Module,

        [Parameter(Mandatory = $true)]
        [int] $ExitCode,

        [Parameter(Mandatory = $true)]
        [double] $WallSeconds
    )

    [pscustomobject] @{
        Module          = $Module
        Suites          = 0
        Tests           = 0
        Passed          = 0
        Failures        = 0
        Errors          = 0
        Skipped         = 0
        DurationSeconds = [math]::Round($WallSeconds, 2)
        Status          = 'FAIL'
        ExitCode        = $ExitCode
    }
}

$requiredCommands = @('mvn')
if (-not $BackendOnly) {
    $requiredCommands += @('node', 'npm')
}
foreach ($requiredCommand in $requiredCommands) {
    if (-not (Get-Command $requiredCommand -ErrorAction SilentlyContinue)) {
        Write-Error "Khong tim thay lenh '$requiredCommand' trong PATH."
        exit 2
    }
}

try {
    $java21Home = Find-Java21Home
}
catch {
    Write-Error $_.Exception.Message
    exit 2
}

$env:JAVA_HOME = $java21Home
$env:Path = "$(Join-Path $java21Home 'bin');$env:Path"

Write-Host "Repository : $PSScriptRoot" -ForegroundColor Cyan
Write-Host "JAVA_HOME  : $env:JAVA_HOME" -ForegroundColor Cyan
Write-Host "Java       : $((& java -version 2>&1 | Select-Object -First 1) -replace '^java\.exe\s*:\s*', '')" -ForegroundColor Cyan

$dockerAvailable = $false
if (Get-Command docker -ErrorAction SilentlyContinue) {
    & docker info --format '{{.ServerVersion}}' *> $null
    $dockerAvailable = $LASTEXITCODE -eq 0
}

if ($dockerAvailable) {
    Write-Host 'Docker     : available' -ForegroundColor Green
}
else {
    Write-Warning 'Docker daemon khong hoat dong. Testcontainers co the bi skip hoac error.'
}

$results = @()
$totalWatch = [System.Diagnostics.Stopwatch]::StartNew()

Push-Location $PSScriptRoot
try {
    foreach ($module in $modules) {
        Write-Host "`n========== $module ==========" -ForegroundColor Cyan

        $pomPath = Join-Path $module 'pom.xml'
        if (-not (Test-Path -LiteralPath $pomPath)) {
            Write-Error "Khong tim thay $pomPath"
            $results += New-FailedResult -Module $module -ExitCode 2 -WallSeconds 0
            continue
        }

        $mavenArguments = @(
            '--no-transfer-progress',
            '-q',
            '-f',
            $pomPath,
            '-Ddebug=false',
            '-Dlogging.level.org.hibernate.SQL=OFF'
        )
        if ($module -eq 'server\notification-service' -and
            -not [string]::IsNullOrWhiteSpace($NotificationTemplateRemoteUri)) {
            $mavenArguments += "-Dnotification.template.remote-uri=$NotificationTemplateRemoteUri"
        }
        $mavenArguments += @('clean', 'test')

        $moduleWatch = [System.Diagnostics.Stopwatch]::StartNew()
        & mvn @mavenArguments
        $moduleExitCode = $LASTEXITCODE
        $moduleWatch.Stop()

        $moduleResult = Read-SurefireResult `
            -Module $module `
            -ExitCode $moduleExitCode `
            -WallSeconds $moduleWatch.Elapsed.TotalSeconds

        $results += $moduleResult
        $moduleResult | Format-Table Module, Tests, Passed, Failures, Errors, Skipped, DurationSeconds, Status -AutoSize
    }

    if (-not $BackendOnly) {
        Write-Host "`n========== client ==========" -ForegroundColor Cyan

        $clientWatch = [System.Diagnostics.Stopwatch]::StartNew()
        $vitestExecutable = Join-Path 'client' 'node_modules\.bin\vitest.cmd'
        $frontendReady = $true

        if (-not (Test-Path -LiteralPath $vitestExecutable)) {
            Write-Host 'Chua co node_modules; dang chay npm ci...' -ForegroundColor Yellow
            & npm '--prefix' 'client' 'ci' '--no-audit' '--no-fund'
            if ($LASTEXITCODE -ne 0) {
                $frontendReady = $false
                $frontendExitCode = $LASTEXITCODE
                Write-Error 'npm ci that bai; bo qua frontend tests.'
            }
        }

        if ($frontendReady) {
            $vitestReport = Join-Path ([System.IO.Path]::GetTempPath()) ("lorafilm-vitest-$([guid]::NewGuid().ToString('N')).json")
            try {
                & npm '--prefix' 'client' 'test' '--' '--reporter=json' "--outputFile=$vitestReport"
                $frontendExitCode = $LASTEXITCODE

                if (Test-Path -LiteralPath $vitestReport) {
                    $frontendReport = Get-Content -LiteralPath $vitestReport -Raw | ConvertFrom-Json
                    $frontendStatus = if ($frontendExitCode -eq 0 -and [int] $frontendReport.numFailedTests -eq 0) { 'PASS' } else { 'FAIL' }

                    $results += [pscustomobject] @{
                        Module          = 'client'
                        Suites          = @($frontendReport.testResults).Count
                        Tests           = [int] $frontendReport.numTotalTests
                        Passed          = [int] $frontendReport.numPassedTests
                        Failures        = [int] $frontendReport.numFailedTests
                        Errors          = 0
                        Skipped         = [int] $frontendReport.numPendingTests
                        DurationSeconds = 0
                        Status          = $frontendStatus
                        ExitCode        = $frontendExitCode
                    }
                }
                else {
                    Write-Error 'Vitest khong tao JSON report.'
                    $results += New-FailedResult -Module 'client' -ExitCode 2 -WallSeconds $clientWatch.Elapsed.TotalSeconds
                }
            }
            finally {
                if (-not [string]::IsNullOrWhiteSpace($vitestReport) -and (Test-Path -LiteralPath $vitestReport)) {
                    Remove-Item -LiteralPath $vitestReport -Force
                }
            }
        }
        else {
            $results += New-FailedResult -Module 'client' -ExitCode $frontendExitCode -WallSeconds $clientWatch.Elapsed.TotalSeconds
        }

        $clientWatch.Stop()
        $clientResult = @($results | Where-Object { $_.Module -eq 'client' })[-1]
        $clientResult.DurationSeconds = [math]::Round($clientWatch.Elapsed.TotalSeconds, 2)
    }
}
finally {
    Pop-Location
    $totalWatch.Stop()
}

Write-Host "`n==================== TONG KET ====================" -ForegroundColor Cyan
$results |
    Select-Object Module, Suites, Tests, Passed, Failures, Errors, Skipped, DurationSeconds, Status |
    Format-Table -AutoSize

$totals = [pscustomobject] @{
    Modules         = $results.Count
    Suites          = ($results | Measure-Object -Property Suites -Sum).Sum
    Tests           = ($results | Measure-Object -Property Tests -Sum).Sum
    Passed          = ($results | Measure-Object -Property Passed -Sum).Sum
    Failures        = ($results | Measure-Object -Property Failures -Sum).Sum
    Errors          = ($results | Measure-Object -Property Errors -Sum).Sum
    Skipped         = ($results | Measure-Object -Property Skipped -Sum).Sum
    DurationSeconds = [math]::Round($totalWatch.Elapsed.TotalSeconds, 2)
}

Write-Host 'Tong:' -ForegroundColor Cyan
$totals | Format-List

$failedModules = @($results | Where-Object { $_.Status -eq 'FAIL' })
if ($failedModules.Count -gt 0) {
    Write-Host "FAILED: $($failedModules.Module -join ', ')" -ForegroundColor Red
    exit 1
}

Write-Host 'ALL TESTS PASSED' -ForegroundColor Green
exit 0
