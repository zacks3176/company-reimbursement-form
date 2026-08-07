param(
  [Parameter(Mandatory = $true)][string]$StatePath,
  [Parameter(Mandatory = $true)][string]$ConfigPath,
  [Parameter(Mandatory = $true)][string]$SkillRoot
)

$ErrorActionPreference = 'Stop'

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
$registeredTask = Get-ScheduledTask -TaskName $config.taskName
$taskInfo = Get-ScheduledTaskInfo -TaskName $config.taskName
$expectedDay = $days[[int]$config.reminderWeekday - 1]
$expectedDayMask = @{ Sunday = 1; Monday = 2; Tuesday = 4; Wednesday = 8; Thursday = 16; Friday = 32; Saturday = 64 }[$expectedDay]
$matchingAction = @($registeredTask.Actions | Where-Object {
  $_.Execute -eq $node -and $_.Arguments -eq $arguments
})
$matchingTrigger = @($registeredTask.Triggers | Where-Object {
  $_.CimClass.CimClassName -eq 'MSFT_TaskWeeklyTrigger' -and
  [int]$_.DaysOfWeek -eq $expectedDayMask -and
  ([datetime]$_.StartBoundary).ToString('HH:mm') -eq $config.reminderTime
})
if ($registeredTask.TaskName -ne $config.taskName) { throw "Registered task name did not match '$($config.taskName)'." }
if ($matchingAction.Count -ne 1) { throw 'Registered task action did not match the Node reminder command.' }
if ($matchingTrigger.Count -ne 1) { throw "Registered weekly trigger did not match $expectedDay $($config.reminderTime)." }
if ($taskInfo.NextRunTime -eq [datetime]::MinValue) { throw 'Registered task has no NextRunTime.' }
Write-Output "Registered scheduled task '$($config.taskName)' for $expectedDay $($config.reminderTime)."
Write-Output "NextRunTime: $($taskInfo.NextRunTime.ToString('o'))"
