@echo off
echo === Starting Local Windows Executable Build ===

REM Check for virtual environment
if exist .venv (
    echo Using virtual environment .venv
    set "PIP_PATH=.venv\Scripts\pip"
    set "PYINSTALLER_PATH=.venv\Scripts\pyinstaller"
) else if exist venv (
    echo Using virtual environment venv
    set "PIP_PATH=venv\Scripts\pip"
    set "PYINSTALLER_PATH=venv\Scripts\pyinstaller"
) else (
    echo No virtual environment found. Creating one...
    python -m venv .venv
    set "PIP_PATH=.venv\Scripts\pip"
    set "PYINSTALLER_PATH=.venv\Scripts\pyinstaller"
)

echo Installing/updating dependencies...
%PIP_PATH% install --upgrade pip
%PIP_PATH% install -r requirements.txt
%PIP_PATH% install pyinstaller

echo Building standalone executable...
%PYINSTALLER_PATH% --clean --onefile --add-data "static;static" main.py

if exist dist\main.exe (
    if exist dist\pixelreference_windows.exe del dist\pixelreference_windows.exe
    rename dist\main.exe pixelreference_windows.exe
    echo === Build Complete! Executable created: dist\pixelreference_windows.exe ===
) else (
    echo === Build Failed! ===
)
pause
