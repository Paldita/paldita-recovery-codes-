// Postinstall helper script: provides platform-specific guidance after npm install
const os = require('os');
if (os.platform() === 'win32') {
  console.log('Windows detected. If you see PowerShell script execution blocked, run scripts/enable-powershell.ps1 as Administrator or run:');
  console.log('  Set-ExecutionPolicy RemoteSigned -Scope CurrentUser');
  console.log('Or run the project inside WSL or CMD to avoid PowerShell policy issues.');
}
process.exit(0);
