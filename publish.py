#!/usr/bin/env python3
"""把 db.json 提交并推送到远端；没有 git 的环境下可用 GitHub API 上传。

用法：
    python publish.py                # 提交并推送（github + origin）
    python publish.py --dry-run      # 只检查有没有变化，不提交
    python publish.py --api          # 走 GitHub REST API，用 GITHUB_TOKEN 上传
    python publish.py --watch        # 监听 db.json，改完自动发布
    python publish.py --watch 5      # 每 5 秒检查一次

依赖：只用到标准库，Python 3.8+。
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "db.json"
REMOTES = ("github", "origin")
REPO = os.environ.get("PUBLISH_REPO", "chris-g-h/weekWorld")
BRANCH = os.environ.get("PUBLISH_BRANCH", "main")

# 老版本 Windows 控制台是 GBK，直接 print 中文可能报错，这里降级成替换字符
try:
    sys.stdout.reconfigure(errors="replace")
except Exception:  # noqa: BLE001
    pass


def log(msg: str) -> None:
    print(msg, flush=True)


def system_proxy() -> dict:
    """GitHub 在国内通常要代理，优先用环境变量，其次读 Windows 系统代理。"""
    if os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy"):
        return {}
    if os.name != "nt":
        return {}
    try:
        import winreg

        key = winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Internet Settings",
        )
        enabled, _ = winreg.QueryValueEx(key, "ProxyEnable")
        if not enabled:
            return {}
        server, _ = winreg.QueryValueEx(key, "ProxyServer")
    except OSError:
        return {}
    except Exception:
        return {}

    server = str(server or "").strip()
    if "=" in server:  # http=127.0.0.1:7897;https=127.0.0.1:7897
        pairs = {}
        for part in server.split(";"):
            if "=" in part:
                scheme, value = part.split("=", 1)
                pairs[scheme.strip().lower()] = value.strip()
        server = pairs.get("https") or pairs.get("http") or ""
    if not server:
        return {}
    proxy = server if server.startswith(("http://", "https://")) else f"http://{server}"
    return {"HTTPS_PROXY": proxy, "HTTP_PROXY": proxy}


def git(args: list[str], env: dict) -> tuple[bool, str]:
    cmd = ["git", *args]
    try:
        result = subprocess.run(
            cmd,
            cwd=ROOT,
            env={**os.environ, **env, "GIT_TERMINAL_PROMPT": "0"},
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=180,
        )
        ok = result.returncode == 0
        return ok, (result.stdout + result.stderr).strip()
    except Exception as exc:  # noqa: BLE001
        return False, str(exc)


def has_db_change(env: dict) -> bool:
    ok, _ = git(["diff", "--quiet", "--", "db.json"], env)
    return not ok  # 有差异时 git diff --quiet 退出码为 1


def publish_git(dry_run: bool = False) -> int:
    if not DB_PATH.exists():
        log(f"找不到 {DB_PATH}")
        return 1
    env = system_proxy()
    if env:
        log(f"使用系统代理 {env['HTTPS_PROXY']}")

    if not has_db_change(env):
        log("db.json 没有变化，无需提交")
        return 0
    if dry_run:
        log("检测到 db.json 有变化（--dry-run，不提交）")
        return 0

    stamp = time.strftime("%Y/%m/%d %H:%M:%S")
    for args in (
        ["add", "db.json"],
        ["commit", "-m", f"chore: 更新 db.json（{stamp}）"],
    ):
        ok, output = git(args, env)
        log(f"$ git {' '.join(args)}")
        if output:
            log(output)
        if not ok:
            log("提交失败，已停止")
            return 1

    failed = []
    for remote in REMOTES:
        ok, output = git(["push", remote, f"HEAD:{BRANCH}"], env)
        log(f"$ git push {remote} HEAD:{BRANCH}")
        if output:
            log(output)
        if not ok:
            failed.append(remote)

    if failed:
        log(f"推送失败：{', '.join(failed)}")
        return 1
    log("已推送，GitHub Actions 会自动部署，约 1～2 分钟后生效")
    return 0


def api_request(method: str, url: str, token: str, payload: dict | None = None) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("User-Agent", "week-world-publish")
    if data:
        req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=60) as res:
        body = res.read().decode("utf-8")
        return json.loads(body) if body else {}


def publish_api(dry_run: bool = False) -> int:
    """走 GitHub Contents API，只需要一个 token，不依赖 git。"""
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if not token:
        log("没有找到 GITHUB_TOKEN / GH_TOKEN 环境变量，无法通过 API 上传")
        return 1

    for key, value in system_proxy().items():
        os.environ.setdefault(key, value)

    content = DB_PATH.read_text(encoding="utf-8")
    encoded = base64.b64encode(content.encode("utf-8")).decode("ascii")
    api = f"https://api.github.com/repos/{REPO}/contents/db.json"

    try:
        info = api_request("GET", f"{api}?ref={BRANCH}", token)
    except Exception as exc:  # noqa: BLE001
        log(f"读取远端文件失败：{exc}")
        return 1

    remote_encoded = (info.get("content") or "").replace("\n", "")
    if remote_encoded == encoded:
        log("远端 db.json 与本地一致，无需上传")
        return 0
    if dry_run:
        log("检测到差异（--dry-run，不上传）")
        return 0

    payload = {
        "message": f"chore: 更新 db.json（{time.strftime('%Y/%m/%d %H:%M:%S')}）",
        "content": encoded,
        "sha": info.get("sha"),
        "branch": BRANCH,
    }
    try:
        result = api_request("PUT", api, token, payload)
    except Exception as exc:  # noqa: BLE001
        log(f"上传失败：{exc}")
        return 1
    log(f"已提交 {result.get('commit', {}).get('sha', '')[:7]}，GitHub Actions 会自动部署")
    return 0


def watch(interval: int, mode: str) -> int:
    log(f"监听 {DB_PATH}，每 {interval} 秒检查一次，Ctrl+C 结束")
    mtime = DB_PATH.stat().st_mtime if DB_PATH.exists() else 0
    while True:
        time.sleep(interval)
        if not DB_PATH.exists():
            continue
        current = DB_PATH.stat().st_mtime
        if current == mtime:
            continue
        mtime = current
        log(f"\n[{time.strftime('%H:%M:%S')}] 检测到 db.json 变化，开始发布")
        code = publish_api() if mode == "api" else publish_git()
        if code != 0:
            log("上次发布失败，下一次文件变化时会重试")


def main() -> int:
    parser = argparse.ArgumentParser(description="把 db.json 发布到仓库")
    parser.add_argument("--api", action="store_true", help="用 GitHub REST API 上传（需要 GITHUB_TOKEN）")
    parser.add_argument("--dry-run", action="store_true", help="只检查差异，不提交")
    parser.add_argument("--watch", nargs="?", const="3", default=None, metavar="秒", help="监听文件变化自动发布")
    args = parser.parse_args()

    mode = "api" if args.api else "git"
    if args.watch is not None:
        try:
            interval = max(1, int(args.watch))
        except ValueError:
            interval = 3
        try:
            return watch(interval, mode)
        except KeyboardInterrupt:
            log("\n已停止监听")
            return 0

    return publish_api(args.dry_run) if args.api else publish_git(args.dry_run)


if __name__ == "__main__":
    sys.exit(main())