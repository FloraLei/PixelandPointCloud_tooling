#!/bin/bash
# Local build script for Linux/macOS

# Exit on error
set -e

echo "=== Starting Local Executable Build ==="

# Check Python environment
if [ -d ".venv" ]; then
    echo "Using virtual environment .venv"
    PIP_PATH=".venv/bin/pip"
    PYINSTALLER_PATH=".venv/bin/pyinstaller"
elif [ -d "venv" ]; then
    echo "Using virtual environment venv"
    PIP_PATH="venv/bin/pip"
    PYINSTALLER_PATH="venv/bin/pyinstaller"
else
    echo "No virtual environment found. Creating one..."
    python3 -m venv .venv
    PIP_PATH=".venv/bin/pip"
    PYINSTALLER_PATH=".venv/bin/pyinstaller"
fi

# Ensure PyInstaller is installed
echo "Installing/updating dependencies..."
$PIP_PATH install --upgrade pip
$PIP_PATH install -r requirements.txt
$PIP_PATH install pyinstaller

# Build
echo "Building standalone executable..."
$PYINSTALLER_PATH --clean --onefile --add-data "static:static" main.py

# Rename output based on OS
OS_NAME=$(uname -s)
if [ "$OS_NAME" = "Darwin" ]; then
    mv dist/main dist/pixelreference_macos
    echo "=== Build Complete! Executable created: dist/pixelreference_macos ==="
else
    mv dist/main dist/pixelreference_linux
    echo "=== Build Complete! Executable created: dist/pixelreference_linux ==="
fi
