<#
.SYNOPSIS
  Self-maintaining home hosting for Jewish History Quest (Windows, no admin rights needed).

.DESCRIPTION
  1. Makes sure the production Next.js server (web/.next-prod, port 3000) is up;
     starts it if nothing listens on :3000 (builds .next-prod first if it is missing).
  2. Makes sure a Cloudflare quick tunnel (cloudflared) points to http://127.0.0.1:3000;
     (re)starts it when it is dead or its public address stops answering.
  3. Reads the new *.trycloudflare.com address from the cloudflared log and, if it differs
     from deploy/public-url.txt on origin/main, pushes a commit that changes ONLY that file.
     The commit is built with git plumbing on top of origin/main in a temporary index, so the
     working tree, the real index and other people's uncommitted files are never touched.
     The push triggers .github/workflows/pages.yml, which re-points
     https://tsurevd.github.io/jewish-history-quest/ to the new address.

  Without -Watch the script does one pass and exits (processes keep running).
  With -Watch it repeats the check every -IntervalSec seconds (used by the logon autostart,
  see deploy/install-autostart.ps1).

  Runtime files (cloudflared.exe copy, logs, state) live outside the repo in
  %LOCALAPPDATA%\JewishHistoryQuest. No secrets are stored anywhere.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File deploy\site-host.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File deploy\site-host.ps1 -ForceNewTunnel
  powershell -NoProfile -ExecutionPolicy Bypass -File deploy\site-host.ps1 -Watch
#>
[CmdletBinding()]
param(
    [switch]$Watch,
    [int]$IntervalSec = 60,
    [switch]$ForceNewTunnel,
    [switch]$NoPush,
    [int]$Port = 3000,
    [string]$CloudflaredSource = (Join-Path $env:USERPROFILE '.gemini\antigravity\brain\37c6b3fa-09d3-49c8-8f3b-e55cf8759747\scratch\cloudflared.exe')
)

$ErrorActionPreference = 'Continue'
$env:GIT_TERMINAL_PROMPT = '0'

$RepoRoot   = Split-Path -Parent $PSScriptRoot
$WebDir     = Join-Path $RepoRoot 'web'
$UrlRelPath = 'deploy/public-url.txt'
$Branch     = 'main'
$PagesUrl   = 'https://tsurevd.github.io/jewish-history-quest/'
$LocalUrl   = "http://127.0.0.1:$Port"
$TunnelArg  = "--url $LocalUrl"

$HomeDir     = Join-Path $env:LOCALAPPDATA 'JewishHistoryQuest'
$BinDir      = Join-Path $HomeDir 'bin'
$LogDir      = Join-Path $HomeDir 'logs'
$StatePath   = Join-Path $HomeDir 'state.json'
$Cloudflared = Join-Path $BinDir 'cloudflared.exe'
$HostLog     = Join-Path $LogDir 'site-host.log'
New-Item -ItemType Directory -Force -Path $BinDir, $LogDir | Out-Null

function Write-Log([string]$Message) {
    $line = '{0} [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $PID, $Message
    Write-Host $line
    try {
        if ((Test-Path $HostLog) -and (Get-Item $HostLog).Length -gt 5MB) {
            Move-Item -Force $HostLog "$HostLog.1"
        }
        Add-Content -Path $HostLog -Value $line -Encoding UTF8
    } catch {}
}

# ---------- small helpers ----------

function Get-HttpCode([string]$Url, [switch]$Doh, [int]$TimeoutSec = 15) {
    # DNS-over-HTTPS avoids Windows' negative DNS cache for freshly created tunnel hostnames.
    $curlArgs = @('-s', '-o', 'NUL', '-m', "$TimeoutSec", '-w', '%{http_code}')
    if ($Doh) { $curlArgs += @('--doh-url', 'https://1.1.1.1/dns-query') }
    $code = & curl.exe @curlArgs $Url 2>$null
    if (-not $code) { return 0 }
    return [int]$code
}

function Test-Ok([int]$Code) { return ($Code -ge 200 -and $Code -lt 400) }

function Invoke-Git {
    $out = & git -C $RepoRoot @args 2>&1 | ForEach-Object { "$_" }
    return [pscustomobject]@{ Code = $LASTEXITCODE; Out = (($out -join "`n").Trim()) }
}

function Read-State {
    if (Test-Path $StatePath) {
        try { return Get-Content $StatePath -Raw | ConvertFrom-Json } catch {}
    }
    return [pscustomobject]@{ url = $null; pid = $null; log = $null; published = $null }
}

function Save-State($State) {
    $State | ConvertTo-Json | Set-Content -Path $StatePath -Encoding UTF8
}

function Get-TunnelProcesses {
    Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and $_.CommandLine.Contains($TunnelArg) }
}

function Test-Internet {
    return (Test-Ok (Get-HttpCode 'https://www.cloudflare.com/cdn-cgi/trace' -TimeoutSec 10))
}

# ---------- cloudflared binary ----------

function Initialize-Cloudflared {
    if (Test-Path $Cloudflared) { return $true }
    if ($CloudflaredSource -and (Test-Path $CloudflaredSource)) {
        Copy-Item -Force $CloudflaredSource $Cloudflared
        Write-Log "copied cloudflared.exe to $Cloudflared"
        return $true
    }
    Write-Log "ERROR: cloudflared.exe not found at $Cloudflared (source $CloudflaredSource missing). Download it from https://github.com/cloudflare/cloudflared/releases and put it there."
    return $false
}

# ---------- Next.js production server ----------

function Get-NodeExe {
    $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($p in @('C:\nvm4w\nodejs\node.exe', "$env:ProgramFiles\nodejs\node.exe")) {
        if (Test-Path $p) { return $p }
    }
    return $null
}

function Test-PortListening {
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Initialize-Server {
    if (Test-Ok (Get-HttpCode "$LocalUrl/")) { return $true }

    if (Test-PortListening) {
        Write-Log "port $Port is listening but not answering yet; waiting up to 90s"
        for ($i = 0; $i -lt 30; $i++) {
            Start-Sleep -Seconds 3
            if (Test-Ok (Get-HttpCode "$LocalUrl/")) { return $true }
        }
        Write-Log "ERROR: something listens on :$Port but does not answer HTTP; not touching it"
        return $false
    }

    $node = Get-NodeExe
    if (-not $node) { Write-Log 'ERROR: node.exe not found'; return $false }
    # Relative path: Start-Process does not quote arguments, and the repo path contains spaces.
    $nextRel = 'node_modules/next/dist/bin/next'
    $nextBin = Join-Path $WebDir $nextRel
    if (-not (Test-Path $nextBin)) { Write-Log "ERROR: $nextBin missing (run npm ci in web/)"; return $false }

    $env:NEXT_DIST_DIR = '.next-prod'   # never touch web/.next (used by the dev server on :3005)
    if (-not (Test-Path (Join-Path $WebDir '.next-prod\BUILD_ID'))) {
        Write-Log 'web/.next-prod has no build; running next build (NEXT_DIST_DIR=.next-prod)'
        $b = Start-Process -FilePath $node -ArgumentList @($nextRel, 'build') -WorkingDirectory $WebDir `
            -WindowStyle Hidden -Wait -PassThru `
            -RedirectStandardOutput (Join-Path $LogDir 'next-build.log') `
            -RedirectStandardError (Join-Path $LogDir 'next-build.err')
        if ($b.ExitCode -ne 0) { Write-Log "ERROR: next build failed (exit $($b.ExitCode)), see $LogDir\next-build.err"; return $false }
    }

    Write-Log "starting next start on :$Port"
    $p = Start-Process -FilePath $node -ArgumentList @($nextRel, 'start', '-H', '0.0.0.0', '-p', "$Port") `
        -WorkingDirectory $WebDir -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $LogDir 'next-start.log') `
        -RedirectStandardError (Join-Path $LogDir 'next-start.err')
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Seconds 3
        if (Test-Ok (Get-HttpCode "$LocalUrl/")) { Write-Log "next server is up (pid $($p.Id))"; return $true }
        if ($p.HasExited) { break }
    }
    Write-Log "ERROR: next server did not come up, see $LogDir\next-start.err"
    return $false
}

# ---------- tunnel ----------

function Stop-Tunnels {
    foreach ($t in @(Get-TunnelProcesses)) {
        Write-Log "stopping old tunnel pid $($t.ProcessId)"
        Stop-Process -Id $t.ProcessId -Force -ErrorAction SilentlyContinue
    }
}

function Start-Tunnel {
    Stop-Tunnels
    Get-ChildItem $LogDir -Filter 'cloudflared-*.log' -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) } | Remove-Item -Force -ErrorAction SilentlyContinue

    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $errLog = Join-Path $LogDir "cloudflared-$stamp.log"
    $outLog = Join-Path $LogDir "cloudflared-$stamp.out.log"
    $p = Start-Process -FilePath $Cloudflared -ArgumentList @('tunnel', '--no-autoupdate', '--url', $LocalUrl) `
        -WindowStyle Hidden -PassThru -RedirectStandardError $errLog -RedirectStandardOutput $outLog
    Write-Log "started cloudflared pid $($p.Id), log $errLog"

    $url = $null
    for ($i = 0; $i -lt 60 -and -not $url; $i++) {
        Start-Sleep -Seconds 1
        if ($p.HasExited) { break }
        $text = (Get-Content $errLog, $outLog -Raw -ErrorAction SilentlyContinue) -join "`n"
        $m = [regex]::Match($text, 'https://[a-z0-9-]+\.trycloudflare\.com')
        if ($m.Success) { $url = $m.Value }
    }
    if (-not $url) {
        Write-Log "ERROR: cloudflared did not report a trycloudflare.com address (exited=$($p.HasExited))"
        if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
        return $null
    }
    Write-Log "tunnel address: $url"

    for ($i = 0; $i -lt 30; $i++) {
        if (Test-Ok (Get-HttpCode "$url/" -Doh)) { Write-Log 'tunnel answers through Cloudflare'; break }
        Start-Sleep -Seconds 3
    }
    return [pscustomobject]@{ url = $url; pid = $p.Id; log = $errLog }
}

function Test-TunnelHealthy([string]$Url) {
    if (-not $Url) { return $false }
    for ($i = 0; $i -lt 3; $i++) {
        if (Test-Ok (Get-HttpCode "$Url/" -Doh)) { return $true }
        # Fallback to system DNS: if DoH (1.1.1.1) is blocked on this network, a working tunnel
        # must not be reported dead (that would recreate the tunnel every 3 minutes).
        if (Test-Ok (Get-HttpCode "$Url/")) { return $true }
        Start-Sleep -Seconds 5
    }
    return $false
}

# ---------- publish deploy/public-url.txt ----------

function Publish-Url([string]$Url) {
    if ($NoPush) { Write-Log "NoPush: would publish $Url"; return $true }

    for ($attempt = 1; $attempt -le 3; $attempt++) {
        $r = Invoke-Git fetch --quiet origin $Branch
        if ($r.Code -ne 0) { Write-Log "git fetch failed: $($r.Out)"; return $false }
        $base = (Invoke-Git rev-parse "origin/$Branch").Out
        $current = (Invoke-Git show "origin/${Branch}:$UrlRelPath").Out.Trim()
        if ($current -eq $Url) {
            Write-Log "origin/$Branch already points to $Url"
            Sync-LocalBranch
            return $true
        }
        if ($current -and $current -notmatch '^https://[a-z0-9-]+\.trycloudflare\.com/?$') {
            # A permanent host (e.g. Render) is published: never replace it with a temporary tunnel.
            Write-Log "origin/$Branch $UrlRelPath points to a non-tunnel address ($current); not overwriting it"
            return $true
        }

        $tmpBlob = [IO.Path]::GetTempFileName()
        $tmpIndex = [IO.Path]::GetTempFileName()
        try {
            [IO.File]::WriteAllText($tmpBlob, "$Url`n", (New-Object Text.UTF8Encoding($false)))
            $blob = (Invoke-Git hash-object -w --no-filters $tmpBlob).Out
            Remove-Item $tmpIndex -Force
            $env:GIT_INDEX_FILE = $tmpIndex
            try {
                $r1 = Invoke-Git read-tree $base
                $r2 = Invoke-Git update-index --add --cacheinfo "100644,$blob,$UrlRelPath"
                $tree = Invoke-Git write-tree
            } finally {
                Remove-Item Env:\GIT_INDEX_FILE -ErrorAction SilentlyContinue
            }
            if ($r1.Code -or $r2.Code -or $tree.Code) { Write-Log "git plumbing failed: $($r1.Out) $($r2.Out) $($tree.Out)"; return $false }

            # Safety net: the new tree must differ from origin/main in exactly one path.
            $changed = (Invoke-Git diff-tree -r --name-only $base $tree.Out).Out
            if ($changed -ne $UrlRelPath) { Write-Log "ERROR: refusing to push, unexpected changes: $changed"; return $false }

            $commit = Invoke-Git commit-tree $tree.Out -p $base -m 'chore(pages): update full-site tunnel URL after restart (auto, deploy/site-host.ps1)'
            if ($commit.Code -ne 0) { Write-Log "git commit-tree failed: $($commit.Out)"; return $false }
            $push = Invoke-Git push --quiet origin "$($commit.Out):refs/heads/$Branch"
            if ($push.Code -eq 0) {
                Write-Log "pushed $($commit.Out.Substring(0,7)) to origin/${Branch}: $UrlRelPath = $Url"
                $script:PublishedAt = Get-Date
                Invoke-Git fetch --quiet origin $Branch | Out-Null
                Sync-LocalBranch
                return $true
            }
            Write-Log "git push failed (attempt $attempt): $($push.Out)"
        } finally {
            Remove-Item $tmpBlob, $tmpIndex -Force -ErrorAction SilentlyContinue
        }
        Start-Sleep -Seconds 5
    }
    return $false
}

function Sync-LocalBranch {
    # Fast-forward the local checkout only when the sole difference is deploy/public-url.txt
    # and that file has no local edits; otherwise leave the working copy alone.
    $head = (Invoke-Git rev-parse --abbrev-ref HEAD).Out
    if ($head -ne $Branch) { return }
    $diff = (Invoke-Git diff --name-only HEAD "origin/$Branch").Out
    if (-not $diff) { return }
    if ($diff -ne $UrlRelPath) { Write-Log "local $Branch differs from origin by more than $UrlRelPath; not fast-forwarding"; return }
    if ((Invoke-Git status --porcelain -- $UrlRelPath).Out) { Write-Log "$UrlRelPath has local edits; not fast-forwarding"; return }
    $ff = Invoke-Git merge --ff-only --quiet "origin/$Branch"
    if ($ff.Code -eq 0) { Write-Log "fast-forwarded local $Branch" } else { Write-Log "fast-forward skipped: $($ff.Out)" }
}

# ---------- one pass ----------

$script:Failures = 0
$script:TunnelFailures = 0
$script:NextTunnelAttempt = [datetime]::MinValue

function Invoke-Pass([bool]$First) {
    if (-not (Initialize-Cloudflared)) { return }
    if (-not (Initialize-Server)) { return }

    $state = Read-State
    $tunnels = @(Get-TunnelProcesses)
    $restart = $false

    if ($ForceNewTunnel -and $First) {
        $restart = $true; Write-Log 'ForceNewTunnel requested'
    } elseif ($tunnels.Count -eq 0) {
        $restart = $true; Write-Log 'no tunnel process running'
    } else {
        $alive = $state.pid -and ($tunnels | Where-Object { $_.ProcessId -eq $state.pid })
        if (-not $alive) {
            # Tunnel started by someone else (e.g. by hand): adopt it if the published address works.
            $published = (Get-Content (Join-Path $RepoRoot $UrlRelPath) -ErrorAction SilentlyContinue | Select-Object -First 1)
            if ($published) { $published = $published.Trim() }
            if (Test-TunnelHealthy $published) {
                Write-Log "adopting running tunnel pid $($tunnels[0].ProcessId) at $published"
                $state = [pscustomobject]@{ url = $published; pid = $tunnels[0].ProcessId; log = $null; published = $published }
                Save-State $state
            } else {
                $restart = $true; Write-Log 'running tunnel has unknown/unhealthy address'
            }
        } elseif (Test-TunnelHealthy $state.url) {
            $script:Failures = 0
        } else {
            $script:Failures++
            Write-Log "tunnel $($state.url) not answering (consecutive failures: $script:Failures)"
            if (-not (Test-Internet)) {
                Write-Log 'no internet connectivity; keeping the tunnel and waiting'
            } elseif ($script:Failures -ge 3 -or -not $Watch) {
                $restart = $true
            }
        }
    }

    if ($restart) {
        $script:Failures = 0
        # Cloudflare rate-limits quick tunnel creation (HTTP 429), so back off after failures:
        # 1, 2, 4, 8, 15 minutes between attempts.
        if ((Get-Date) -lt $script:NextTunnelAttempt) {
            Write-Log "tunnel creation backing off until $($script:NextTunnelAttempt.ToString('HH:mm:ss'))"
            return
        }
        $t = Start-Tunnel
        if (-not $t) {
            $script:TunnelFailures++
            $delay = [Math]::Min(60 * [Math]::Pow(2, $script:TunnelFailures - 1), 900)
            $script:NextTunnelAttempt = (Get-Date).AddSeconds($delay)
            Write-Log "next tunnel attempt in $delay s"
            return
        }
        $script:TunnelFailures = 0
        $script:NextTunnelAttempt = [datetime]::MinValue
        $state = [pscustomobject]@{ url = $t.url; pid = $t.pid; log = $t.log; published = $null }
        Save-State $state
    }

    # Every few minutes re-check origin/main even if nothing changed locally: if someone pushed a
    # different (e.g. stale, dead) trycloudflare.com address, put the working one back.
    # Publish-Url never overwrites a permanent (non-trycloudflare) address.
    $recheck = $Watch -and $script:Failures -eq 0 -and
        (((Get-Date) - $script:LastOriginCheck).TotalMinutes -ge $script:OriginCheckMin)
    if ($state.url -and ($First -or $recheck -or $state.published -ne $state.url)) {
        $script:LastOriginCheck = Get-Date
        if (Publish-Url $state.url) {
            $state.published = $state.url
            Save-State $state
        }
    }

    if ($Watch -and $state.url -and $state.published -eq $state.url) { Confirm-PagesRedirect $state.url }
}

$script:PublishedAt = Get-Date   # set again by Publish-Url after every real push
$script:LastRedeploy = [datetime]::MinValue
$script:LastOriginCheck = Get-Date
$script:OriginCheckMin = 5

function Confirm-PagesRedirect([string]$Url) {
    # GitHub Pages deploys sometimes fail transiently ("Fetching artifact metadata failed").
    # If the live redirect still is not pointing at $Url 6+ minutes after publishing, re-dispatch
    # the Pages workflow (at most every 15 minutes). Needs an authenticated GitHub CLI; skipped otherwise.
    if (((Get-Date) - $script:PublishedAt).TotalMinutes -lt 6) { return }
    if (((Get-Date) - $script:LastRedeploy).TotalMinutes -lt 15) { return }
    $html = & curl.exe -s -m 15 "$PagesUrl`?nocache=$(Get-Random)" 2>$null
    if (-not $html) { return }
    if (($html -join "`n").Contains("url=$Url")) { return }
    if ((Invoke-Git show "origin/${Branch}:$UrlRelPath").Out.Trim() -ne $Url) { return }  # a permanent host is published
    $script:LastRedeploy = Get-Date
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { Write-Log "Pages redirect is stale and gh CLI is missing; re-run the Pages workflow by hand"; return }
    Push-Location $RepoRoot
    try { $out = & gh workflow run pages.yml --ref $Branch 2>&1 | Out-String } finally { Pop-Location }
    Write-Log "Pages redirect still stale; dispatched pages.yml (exit $LASTEXITCODE) $($out.Trim())"
}

# ---------- main ----------

$mutex = New-Object System.Threading.Mutex($false, 'Local\JewishHistoryQuest-SiteHost')
$owned = $false
try { $owned = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
if (-not $owned) {
    Write-Log 'another site-host instance is already running; exiting'
    exit 0
}

try {
    Write-Log "site-host start (watch=$Watch, repo=$RepoRoot)"
    if (-not $Watch) {
        Invoke-Pass $true
        $s = Read-State
        Write-Log "done. site: $($s.url)  published: $($s.published)"
        if ($s.url -and $s.published -eq $s.url) { exit 0 } else { exit 1 }
    }
    $first = $true
    while ($true) {
        try { Invoke-Pass $first } catch { Write-Log "ERROR in pass: $_" }
        $first = $false
        Start-Sleep -Seconds $IntervalSec
    }
} finally {
    $mutex.ReleaseMutex()
}
