#!/bin/bash
# Exit on error
set -e

# Work from the script directory
cd "$(dirname "$0")"

echo "========================================================="
echo "  Initializing PixelReference Bounding Box Annotation Tool"
echo "========================================================="

# Check python3
if ! command -v python3 &> /dev/null; then
    echo "错误: 系统未检测到 python3，请先安装 Python 3。"
    exit 1
fi

# Set up virtual environment
if [ ! -d ".venv" ]; then
    echo "正在创建 Python 虚拟环境 (.venv)..."
    python3 -m venv .venv
fi

# Activate virtual environment
echo "正在激活虚拟环境..."
source .venv/bin/activate

# Install dependencies
echo "正在安装/更新项目依赖包..."
pip install --upgrade pip
pip install -r requirements.txt

# Start FastAPI server
echo ""
echo "========================================================="
echo "  服务器正在启动，请访问网页: http://127.0.0.1:8000"
echo "========================================================="
echo ""

# Try to open the default browser after 1.5s delay
(sleep 1.5 && xdg-open http://127.0.0.1:8000 || echo "提示: 请手动在浏览器中打开 http://127.0.0.1:8000") &

# Launch python server
python3 main.py
