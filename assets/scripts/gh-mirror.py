#!/usr/bin/env python3
"""GitHub 镜像转换 + 并发测速（零依赖，Python 3.7+）。

用法:
    python3 gh-mirror.py <GitHub 链接> [--json] [--timeout 8] [--copy]

输出:
    默认人类可读表格；--json 输出机器可读 JSON。
    自动识别下载类 / 浏览类，并发测速 4 条镜像，标出最快的一条。
"""
import argparse
import concurrent.futures
import json
import re
import sys
import time
import urllib.request
import urllib.error

# 镜像站有时效性，而且「同一条镜像在不同人网络下表现不同」——这里的是候选池，
# 不是「保证可用」的清单。每次都本地并发实测，谁快、谁通用谁，按机器自身网络决定。
# 规则：只增不删。旧条目即使在这台机器上挂了，别人网络下也许还能用；不要因为
# 某一次全超时就把它从池子里摘掉。新增候选请追加在末尾。
DL_PREFIXES = [
    "https://ghproxy.net/",
    "https://gh-proxy.com/",
    "https://moeyy.cn/gh-proxy/",
    "https://github.akams.cn/",
    # v0.1.3 新增候选（实测部分网络可用）
    "https://ghfast.top/",
    "https://ghproxy.cn/",
    "https://ghproxy.cc/",
    "https://ghproxy.link/",
    "https://gh-proxy.net/",
    "https://github.moeyy.xyz/",
    "https://ghproxy-9d2.pages.dev/",
    "https://gh.llkk.cc/",
    "https://hub.fastgit.org/",
    # v0.1.4 新增候选（国内，实测部分网络可用）
    "https://gh-proxy.org/",
    "https://proxy.ghproxy.cn/",
    "https://ghp.li/",
    "https://ghproxy.my/",
    "https://download.fastgit.org/",
    "https://ghfile.geeknote.cn/",
]
WEB_MIRRORS = [
    "bgithub.xyz",
    "kkgithub.com",
    "gitclone.com",
    "github.ur1.fun",
    # v0.1.3 新增候选
    "github.com.cnpmjs.org",
    "ghfast.top",
    "github.moeyy.xyz",
    "gitcode.net",
    "hub.fastgit.xyz",
    "bgithub.me",
    # v0.1.4 新增候选
    "hub.gitmirror.com",
    "u2g.apskun.com",
]
# v0.1.5：高校/云厂商的 GitHub Release 镜像（白名单制，只对 releases/download 链接有效）。
# 规则：<前缀> + github.com/<owner>/<repo>/releases/download/<tag>/<file> 去掉 github.com 部分。
# 它们只镜像了部分热门项目的 release，没收录的会 404/超时——交给本地测速判断，勿当成通用代理。
RELEASE_MIRRORS = [
    "https://mirrors.tuna.tsinghua.edu.cn/github-release/",
    "https://mirrors.aliyun.com/github/releases/",
    "https://mirrors.ustc.edu.cn/github-release/",
    "https://mirrors.bfsu.edu.cn/github-release/",
]

UA = "Mozilla/5.0 (compatible; gh-mirror-speedtest/1.0)"


def is_web_page(url):
    github_page = re.match(r"^https?://(www\.)?github\.com/", url, re.I)
    download = re.search(
        r"releases/download|/archive/|\.git($|\?|#)|raw\.githubusercontent\.com",
        url, re.I,
    )
    return bool(github_page and not download)


def is_release_download(url):
    return bool(re.search(r"github\.com/[^/]+/[^/]+/releases/download/", url, re.I))


def convert(raw):
    url = raw.strip()
    if not url:
        return None
    if not re.match(r"^https?://", url, re.I):
        url = "https://" + url
    if is_web_page(url):
        rest = re.sub(r"^https?://(www\.)?github\.com/?", "", url, flags=re.I)
        links = ["https://%s/%s" % (m, rest) for m in WEB_MIRRORS]
        return {"kind": "web", "type": "网页浏览 · 镜像域名", "links": links}
    links = [p + url for p in DL_PREFIXES]
    # release 下载额外拼高校/云镜像（把 github.com/ 去掉后接在镜像路径后）
    if is_release_download(url):
        rest = re.sub(r"^https?://(www\.)?github\.com/", "", url, flags=re.I)
        links += [p + rest for p in RELEASE_MIRRORS]
    return {"kind": "download", "type": "文件下载 · 加速前缀", "links": links}


def measure(url, timeout):
    """返回 (ok, ms)。读取首段数据才算真通，避免只测到连接。"""
    start = time.monotonic()
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            resp.read(1)  # 拿到第一个字节
            ok = resp.status > 0
        return ok, int((time.monotonic() - start) * 1000)
    except Exception:
        return False, int((time.monotonic() - start) * 1000)


def measure_all(links, timeout):
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(links)) as pool:
        results = list(pool.map(lambda u: measure(u, timeout), links))
    rows = [
        {"url": u, "ok": ok, "ms": ms, "i": i}
        for i, (u, (ok, ms)) in enumerate(zip(links, results))
    ]
    # 通的排前面，再按耗时升序
    rows.sort(key=lambda r: (not r["ok"], r["ms"]))
    return rows


def fmt_speed(row, fastest_i):
    if not row["ok"]:
        return "超时/不可达"
    if row["i"] == fastest_i:
        return "%dms · 最快" % row["ms"]
    return "%dms" % row["ms"]


def copy_to_clipboard(text):
    """尽力复制到系统剪贴板，失败返回 False（不影响主功能）。"""
    import subprocess
    import shutil
    try:
        if shutil.which("pbcopy"):  # macOS
            subprocess.run(["pbcopy"], input=text.encode(), check=True)
            return True
        if shutil.which("xclip"):   # Linux X11
            subprocess.run(["xclip", "-selection", "clipboard"],
                           input=text.encode(), check=True)
            return True
        if shutil.which("wl-copy"):  # Linux Wayland
            subprocess.run(["wl-copy"], input=text.encode(), check=True)
            return True
    except Exception:
        pass
    return False


def main():
    ap = argparse.ArgumentParser(description="GitHub 镜像转换 + 并发测速")
    ap.add_argument("url", help="GitHub 链接")
    ap.add_argument("--json", action="store_true", help="输出 JSON")
    ap.add_argument("--timeout", type=int, default=8, help="单条超时秒数（默认 8）")
    ap.add_argument("--no-copy", action="store_true", help="不尝试复制到剪贴板")
    args = ap.parse_args()

    result = convert(args.url)
    if not result:
        print("错误：请提供 GitHub 链接", file=sys.stderr)
        return 2

    # 原站对照：测 github.com 本身，用来区分「网络不通」和「镜像全挂」。
    site_ok, site_ms = measure("https://github.com", args.timeout)

    rows = measure_all(result["links"], args.timeout)
    best = next((r for r in rows if r["ok"]), None)
    fastest_i = best["i"] if best else -1
    # v0.1.3：全部不可达时不要把第一条（其实是超时链接）当成 fastest 报出去——
    # 那会让人误以为有一条「最快」可用。没有可用镜像就是没有，给 None。
    best_url = best["url"] if best else None

    payload = {
        "input": args.url.strip(),
        "kind": result["kind"],
        "type": result["type"],
        "github_site": {"reachable": site_ok, "ms": site_ms if site_ok else None},
        "fastest": best_url,
        "all_reachable": best is not None,
        "results": [
            {
                "url": r["url"],
                "ok": r["ok"],
                "ms": r["ms"] if r["ok"] else None,
                "fastest": r["i"] == fastest_i,
                "label": fmt_speed(r, fastest_i),
            }
            for r in sorted(rows, key=lambda x: x["i"])
        ],
    }

    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        print("链接类型：%s" % result["type"])
        print("GitHub 原站：%s" % (
            "%dms 可访问" % site_ms if site_ok else "不可访问（当前网络问题，非镜像失效）"))
        print("=" * 60)
        for r in sorted(rows, key=lambda x: x["i"]):
            print("[%d] %s" % (r["i"] + 1, r["url"]))
            print("    %s" % fmt_speed(r, fastest_i))
        print("=" * 60)
        if best:
            print("最快：%s" % best_url)
        elif site_ok:
            print("镜像全部超时（原站可访问，说明这些镜像在当前网络不可用）")
            print("没有可用镜像；原站可直接访问：https://github.com")
        else:
            print("原站与镜像全部不可达，当前网络无法访问 GitHub 相关站点")

    if not args.no_copy:
        if best_url and copy_to_clipboard(best_url):
            if not args.json:
                print("已复制最快链接到剪贴板。")
        elif not best_url:
            pass  # 没有可用镜像，没什么可复制的
        elif not args.json:
            print("（未找到剪贴板工具，请用 --json 取 fastest 字段手动复制）",
                  file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
