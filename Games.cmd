@echo off
cd /d "%~dp0"
start "" http://127.0.0.1:8064/
python -m http.server 8064 --bind 127.0.0.1
