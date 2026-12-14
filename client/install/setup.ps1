<#
.SYNOPSIS
    Interactive Guided Setup Wizard for the EdgeShield PC Client Agent.

.DESCRIPTION
    1. Locates system Python 3.11+.
    2. Creates a dedicated virtual environment (.venv) if not already present.
    3. Installs client dependencies from requirements.txt into the virtual environment.
    4. Prompts for configuration (Server IP, Port, Device ID, Room) and generates client/.env.
    5. Optionally registers the client as an auto-start Scheduled Task or launches it in the background.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\setup.ps1
#>
[CmdletBinding()]
param(
    [string]$ServerIp,
    [string]$ServerPort = "5000",
    [string]$DeviceId,
    [string]$Room,
    [switch]$NonInteractive
)

$ErrorActionPreference = "Stop"

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "    EdgeShield PC Client - Guided Setup Wizard   " -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "This wizard configures your client environment, installs dependencies"
Write-Host "into a dedicated virtual environment (.venv), writes client/.env,"
Write-Host "and optionally registers auto-start on boot/logon."
Write-Host ""

# 1. Resolve paths (self-contained within client folder; no repo root assumption)
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$ClientDir = (Resolve-Path (Join-Path $ScriptDir "..")).Path
$ClientScript = Join-Path $ClientDir "client.py"
$EnvFile = Join-Path $ClientDir ".env"
$VenvDir = Join-Path $ClientDir ".venv"
$ReqFile = Join-Path $ClientDir "requirements.txt"

if (-not (Test-Path $ClientScript)) {
    Write-Error "Could not locate client.py at $ClientScript"
}

# 2. Find system Python 3.11+ (prefer py -3.12 / py -3.11 on Windows, else python)
Write-Host "[*] Detecting system Python 3.11+..." -ForegroundColor Cyan
$SystemPython = $null
$pyLauncher = Get-Command "py.exe" -ErrorAction SilentlyContinue
if ($pyLauncher) {
    $pyArgs = @("-3.12", "-3.11", "-3")
    foreach ($flag in $pyArgs) {
        & $pyLauncher.Source $flag -c "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)" 2>$null
        if ($LASTEXITCODE -eq 0) {
            $SystemPython = "$($pyLauncher.Source) $flag"
            break
        }
    }
}

if (-not $SystemPython) {
    $PyCommands = @("python.exe", "python3.exe", "py.exe")
    foreach ($cmdName in $PyCommands) {
        $cmd = Get-Command $cmdName -ErrorAction SilentlyContinue
        if ($cmd) {
            $testCode = "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)"
            & $cmd.Source -c $testCode 2>$null
            if ($LASTEXITCODE -eq 0) {
                $SystemPython = $cmd.Source
                break
            }
        }
    }
}

if (-not $SystemPython) {
    Write-Host "[!] Error: Python 3.11+ is required but was not found in PATH." -ForegroundColor Red
    Write-Host "    Please install Python 3.11 or newer from https://www.python.org/downloads/ (check 'Add python.exe to PATH')." -ForegroundColor Yellow
    exit 1
}

Write-Host "[+] Located Python interpreter: $SystemPython" -ForegroundColor Green
Write-Host "[*] Client Directory          : $ClientDir" -ForegroundColor Gray
Write-Host ""

# 3. Create client/.venv if it does not exist
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"
$VenvPythonw = Join-Path $VenvDir "Scripts\pythonw.exe"
if (-not (Test-Path $VenvPython)) {
    Write-Host "[*] Creating dedicated virtual environment at $VenvDir..." -ForegroundColor Cyan
    $venvOutput = ""
    if ($SystemPython -match '^(.+\.exe)\s+(-\d.*)$') {
        $baseExe = $Matches[1]
        $extraArg = $Matches[2]
        $venvOutput = & $baseExe $extraArg -m venv $VenvDir 2>&1 | Out-String
    } else {
        $venvOutput = & $SystemPython -m venv $VenvDir 2>&1 | Out-String
    }

    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $VenvPython)) {
        Write-Host "[!] Error: Failed to create virtual environment at $VenvDir" -ForegroundColor Red
        if ($venvOutput) { Write-Host $venvOutput -ForegroundColor DarkGray }
        if ($venvOutput -match "Visual C\+\+|long path|MAX_PATH|FileNotFoundError") {
            Write-Host "    Tip: Enable Windows Long Paths (regedit / Group Policy) or install standard Python from python.org." -ForegroundColor Yellow
        }
        exit 1
    }
    Write-Host "[+] Virtual environment created successfully." -ForegroundColor Green
} else {
    Write-Host "[*] Using existing virtual environment at $VenvDir." -ForegroundColor Gray
}

# 4. Bootstrap pip inside .venv and install dependencies (hard-fail on any error)
Write-Host "[*] Bootstrapping pip inside .venv..." -ForegroundColor Cyan
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"

$ensurepipOut = & $VenvPython -m ensurepip --upgrade 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) {
    $ErrorActionPreference = $prevEAP
    Write-Host "[!] Error: ensurepip failed inside .venv (exit code $LASTEXITCODE)." -ForegroundColor Red
    Write-Host $ensurepipOut
    Write-Host "    Retry command: & '$VenvPython' -m ensurepip --upgrade" -ForegroundColor Yellow
    exit 1
}

$pipUpgradeOut = & $VenvPython -m pip install --no-input --upgrade pip setuptools wheel 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) {
    $ErrorActionPreference = $prevEAP
    Write-Host "[!] Error: Failed to upgrade pip/setuptools/wheel inside .venv (exit code $LASTEXITCODE)." -ForegroundColor Red
    Write-Host $pipUpgradeOut
    Write-Host "    Retry command: & '$VenvPython' -m pip install --no-input --upgrade pip setuptools wheel" -ForegroundColor Yellow
    exit 1
}
Write-Host "[+] pip bootstrapped successfully." -ForegroundColor Green

if (-not (Test-Path $ReqFile)) {
    $ErrorActionPreference = $prevEAP
    Write-Host "[!] Error: requirements.txt not found at $ReqFile." -ForegroundColor Red
    exit 1
}

Write-Host "[*] Installing client dependencies into .venv from requirements.txt..." -ForegroundColor Cyan
$pipInstallOut = & $VenvPython -m pip install --no-input -r $ReqFile 2>&1 | Out-String
$pipExit = $LASTEXITCODE
if ($pipExit -ne 0) {
    $ErrorActionPreference = $prevEAP
    Write-Host "[!] Error: pip install -r requirements.txt failed with exit code $pipExit." -ForegroundColor Red
    Write-Host $pipInstallOut
    Write-Host "    Retry command: & '$VenvPython' -m pip install --no-input -r '$ReqFile'" -ForegroundColor Yellow
    exit 1
}
Write-Host "[+] Dependencies installed successfully." -ForegroundColor Green

# Verify imports inside .venv
Write-Host "[*] Verifying installed Python packages..." -ForegroundColor Cyan
$verifyOut = & $VenvPython -c "import psutil, requests, dotenv; print('OK')" 2>&1 | Out-String
if ($LASTEXITCODE -ne 0 -or $verifyOut -notmatch "OK") {
    $ErrorActionPreference = $prevEAP
    Write-Host "[!] Error: Package import verification failed inside .venv." -ForegroundColor Red
    Write-Host $verifyOut
    Write-Host "    Retry command: & '$VenvPython' -m pip install --no-input -r '$ReqFile'" -ForegroundColor Yellow
    exit 1
}
$ErrorActionPreference = $prevEAP
Write-Host "[+] Import verification passed (psutil, requests, dotenv)." -ForegroundColor Green
Write-Host ""

# 5. Check for existing .env configuration
$WriteConfig = $true
if (Test-Path $EnvFile) {
    Write-Host "[!] An existing configuration file was found at:" -ForegroundColor Yellow
    Write-Host "    $EnvFile" -ForegroundColor Yellow

    if (-not $NonInteractive) {
        $Overwrite = Read-Host "[?] Overwrite existing .env configuration? (y/N)"
        if ($Overwrite -match '^[Yy]$') {
            $Timestamp = Get-Date -Format "yyyyMMddHHmmss"
            $BackupFile = "$EnvFile.bak.$Timestamp"
            Copy-Item $EnvFile $BackupFile
            Write-Host "[*] Existing configuration backed up to $(Split-Path $BackupFile -Leaf)" -ForegroundColor Gray
        } else {
            $WriteConfig = $false
            Write-Host "[*] Keeping existing .env configuration." -ForegroundColor Gray
        }
        Write-Host ""
    }
}

# 6. Interactive Configuration Prompts
if ($WriteConfig) {
    # Prompt: SERVER_IP (Required)
    if (-not $ServerIp) {
        while (-not $ServerIp) {
            $InputIp = Read-Host "Enter Central Server IP or Hostname [Required]"
            $ServerIp = $InputIp.Trim()
            if (-not $ServerIp) {
                Write-Host "[!] Server IP cannot be empty. Please enter a valid IP address or hostname." -ForegroundColor Red
            }
        }
    }

    # Prompt: SERVER_PORT (Default: 5000)
    if (-not $NonInteractive -and $ServerPort -eq "5000") {
        $InputPort = Read-Host "Enter Central Server Port [5000]"
        if ($InputPort.Trim()) {
            $ServerPort = $InputPort.Trim()
        }
    }

    # Prompt: DEVICE_ID (Optional)
    if (-not $DeviceId -and -not $NonInteractive) {
        $InputDevice = Read-Host "Enter Device Identifier (leave blank for PC-<hostname>)"
        $DeviceId = $InputDevice.Trim()
    }

    # Prompt: ROOM (Optional)
    if (-not $Room -and -not $NonInteractive) {
        $InputRoom = Read-Host "Enter Room / Location Tag (e.g. Lab-A, Office-204) [Optional]"
        $Room = $InputRoom.Trim()
    }

    # Advanced options prompt
    $SamplingInterval = 10
    $FlushInterval = 60
    $FlushMax = 20
    $SpoolMax = 5000

    if (-not $NonInteractive) {
        Write-Host ""
        $Advanced = Read-Host "Configure advanced timing/spool parameters? (y/N)"
        if ($Advanced -match '^[Yy]$') {
            $InputSampling = Read-Host "  Sampling interval in seconds [10]"
            if ($InputSampling.Trim()) { $SamplingInterval = [int]$InputSampling.Trim() }

            $InputFlush = Read-Host "  Flush interval in seconds [60]"
            if ($InputFlush.Trim()) { $FlushInterval = [int]$InputFlush.Trim() }

            $InputFlushMax = Read-Host "  Max batch records per flush [20]"
            if ($InputFlushMax.Trim()) { $FlushMax = [int]$InputFlushMax.Trim() }

            $InputSpoolMax = Read-Host "  Max local spool retention records [5000]"
            if ($InputSpoolMax.Trim()) { $SpoolMax = [int]$InputSpoolMax.Trim() }
        }
    }

    # Build .env content
    $EnvContent = @()
    $EnvContent += "# EdgeShield Client Configuration (Generated by setup.ps1)"
    $EnvContent += "SERVER_IP=$ServerIp"
    $EnvContent += "SERVER_PORT=$ServerPort"
    $EnvContent += "SERVER_ENDPOINT=/metrics"

    if ($DeviceId) {
        $EnvContent += "DEVICE_ID=$DeviceId"
    } else {
        $EnvContent += "# DEVICE_ID= (default: PC-<hostname>)"
    }

    if ($Room) {
        $EnvContent += "ROOM=$Room"
    } else {
        $EnvContent += "# ROOM= (default: unassigned)"
    }

    $EnvContent += "SAMPLING_INTERVAL_SECONDS=$SamplingInterval"
    $EnvContent += ""
    $EnvContent += "# Durable Spool & Batching Settings"
    $EnvContent += "FLUSH_INTERVAL_SECONDS=$FlushInterval"
    $EnvContent += "FLUSH_MAX_RECORDS=$FlushMax"
    $EnvContent += "SPOOL_MAX_RECORDS=$SpoolMax"
    $EnvContent += "# SPOOL_DIR=./spool  # Default: client/spool"
    $EnvContent += ""
    $EnvContent += "# File Logging Settings"
    $EnvContent += "LOG_DIR=./logs"
    $EnvContent += "LOG_FILE=./logs/client.log"

    $EnvContent | Out-File -FilePath $EnvFile -Encoding utf8
    Write-Host "[+] Configuration written successfully to $EnvFile" -ForegroundColor Green
    Write-Host ""
}

# 7. Prompt: Auto-start on boot / logon
$BootEnabled = $false
if (-not $NonInteractive) {
    $EnableBoot = Read-Host "Enable automatic start on boot/logon (Scheduled Task)? (Y/n)"
    if ($EnableBoot -notmatch '^[Nn]$') {
        Write-Host "[*] Launching Windows Task Installer..." -ForegroundColor Cyan
        & "$ScriptDir\install_windows.ps1"
        $BootEnabled = $true
    } else {
        # 8. Prompt: Start client now (if auto-start was skipped)
        $StartNow = Read-Host "Start the client agent now in the background? (Y/n)"
        if ($StartNow -notmatch '^[Nn]$') {
            $Launcher = if (Test-Path $VenvPythonw) { $VenvPythonw } else { $VenvPython }
            Write-Host "[*] Launching client agent in background using $(Split-Path $Launcher -Leaf)..." -ForegroundColor Cyan
            Start-Process -FilePath $Launcher -ArgumentList "`"$ClientScript`"" -WorkingDirectory $ClientDir -WindowStyle Hidden
            Write-Host "[+] Client agent started in background." -ForegroundColor Green
        }
    }
}

$LogFile = Join-Path $ClientDir "logs\client.log"
$ResolvedPython = if (Test-Path $VenvPythonw) { $VenvPythonw } else { $VenvPython }

Write-Host ""
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "         EdgeShield Client Setup Complete!        " -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "[*] Virtual environment: $VenvDir" -ForegroundColor Gray
Write-Host "[*] Python executable  : $ResolvedPython" -ForegroundColor Gray
Write-Host "[*] Configuration file : $EnvFile" -ForegroundColor Gray
Write-Host "[*] Log output file    : $LogFile" -ForegroundColor Gray
Write-Host "[*] Live log streaming : Get-Content -Wait -Tail 30 '$LogFile'" -ForegroundColor Yellow
if ($BootEnabled) {
    Write-Host "[*] Auto-Start Task    : EdgeShieldClient" -ForegroundColor Green
    Write-Host "[*] Task Action Binary : $ResolvedPython (Windowless Background)" -ForegroundColor Green
    Write-Host "[*] Health Check Note  : Confirm task is Running: schtasks /Query /TN 'EdgeShieldClient' | Tail logs: Get-Content -Wait -Tail 30 '$LogFile'" -ForegroundColor Cyan
    Write-Host "[*] Task query command : schtasks /Query /TN 'EdgeShieldClient' /V /FO LIST" -ForegroundColor Gray
    Write-Host "[*] Uninstall task     : powershell -ExecutionPolicy Bypass -File '$ScriptDir\uninstall_windows.ps1'" -ForegroundColor Gray
    Write-Host ""
    Write-Host "Verification Checklist:" -ForegroundColor Cyan
    Write-Host "  1. Close all CMD / PowerShell windows -> metrics continue arriving at Central Server." -ForegroundColor Gray
    Write-Host "  2. Run 'schtasks /Query /TN EdgeShieldClient /V /FO LIST' to confirm Task To Run and Start In." -ForegroundColor Gray
    Write-Host "  3. Log off and log on -> agent runs automatically in the background without a console window." -ForegroundColor Gray
} else {
    Write-Host "[*] Manual run command : & '$VenvPython' client.py" -ForegroundColor Gray
    Write-Host "[*] Enable task later  : powershell -ExecutionPolicy Bypass -File '$ScriptDir\install_windows.ps1'" -ForegroundColor Gray
}
Write-Host "==================================================" -ForegroundColor Cyan
