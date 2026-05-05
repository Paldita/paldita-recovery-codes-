Write-Host "This script will set your PowerShell execution policy for the current user to RemoteSigned."
Write-Host "You may be prompted for elevation. If you prefer not to change this setting, run npm from CMD or WSL."
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force
Write-Host "Execution policy set to RemoteSigned for CurrentUser. Restart your shell."
