@echo off
rem The first-hour laptop kit. See docs\FIRST-HOUR.md.
cd /d "%~dp0.."
node scripts\first-hour.js %*
pause
