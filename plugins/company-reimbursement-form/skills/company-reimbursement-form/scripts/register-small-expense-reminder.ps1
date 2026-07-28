param(
  [Parameter(Mandatory = $true)][string]$StatePath,
  [Parameter(Mandatory = $true)][string]$ConfigPath,
  [Parameter(Mandatory = $true)][string]$SkillRoot
)

$config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
if ($config.channel -ne 'feishu') { throw 'This registration script is for Feishu reminders only; config.channel must be feishu.' }
if ([string]::IsNullOrWhiteSpace($config.taskName)) { throw 'Config needs taskName.' }
if ([int]$config.reminderWeekday -lt 1 -or [int]$config.reminderWeekday -gt 7) { throw 'reminderWeekday must be 1 (Monday) through 7 (Sunday).' }
if ($config.reminderTime -notmatch '^([01]\d|2[0-3]):[0-5]\d$') { throw 'reminderTime must use 24-hour HH:mm format.' }

$days = @('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')
$at = [datetime]::ParseExact([string]$config.reminderTime, 'HH:mm', $null)
$node = (Get-Command node -ErrorAction Stop).Source
$script = Join-Path $SkillRoot 'scripts\send_small_expense_reminder.mjs'
$arguments = '"' + $script + '" --state "' + $StatePath + '" --config "' + $ConfigPath + '"'
$action = New-ScheduledTaskAction -Execute $node -Argument $arguments
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days[[int]$config.reminderWeekday - 1] -At $at
Register-ScheduledTask -TaskName $config.taskName -Action $action -Trigger $trigger -Description 'Company reimbursement skill reminder' -Force | Out-Null
Write-Output "Registered scheduled task '$($config.taskName)' for $($days[[int]$config.reminderWeekday - 1]) $($config.reminderTime)."
