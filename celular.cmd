@echo off
rem Arranca KANRI Mobile para verlo en el celular desde cualquier red (Expo + túnel ngrok).
rem Se puede abrir con doble clic o escribir .\celular.cmd en la terminal. Usa npm.cmd para que PowerShell no lo bloquee.
cd /d "%~dp0"
call npm.cmd run tunnel
pause
