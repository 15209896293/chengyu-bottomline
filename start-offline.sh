#!/usr/bin/env bash
# 城域底线 · 离线演示版启动器（macOS / Linux）
cd "$(dirname "$0")" || exit 1
echo "城域底线 · 离线演示版: http://127.0.0.1:8080/chengyu-bottomline/"
python3 dashboard/scripts/serve_offline.py
