/**
 * 镜速 MirrorGo — Client 半：在输入框停靠区提供一个常驻小面板。
 * 粘贴 GitHub 链接 → 列出全部镜像 → 点「测速」由本机并发实测 → 按耗时排序、高亮最快 → 一键复制。
 *
 * 拼链接在前端完成（秒出）；测速走同源 HTTP 路由 /mirror-go/speedtest，
 * 由 Host 半用 Node fetch 真机测速，绕开浏览器跨域。不经过任何云端。
 */
window.__ModuleLoader__.load({
  id: 'mirror-go',
  factory(require) {
    const React = require('react');
    const { useState, useMemo, useCallback } = React;
    const h = React.createElement;

    // 与 gh-mirror.py / index.js 保持同一份候选池（顺序也一致）。只增不删。
    const DL_PREFIXES = [
      'https://ghproxy.net/', 'https://gh-proxy.com/', 'https://moeyy.cn/gh-proxy/',
      'https://github.akams.cn/', 'https://ghfast.top/', 'https://ghproxy.cn/',
      'https://ghproxy.cc/', 'https://ghproxy.link/', 'https://gh-proxy.net/',
      'https://github.moeyy.xyz/', 'https://ghproxy-9d2.pages.dev/', 'https://gh.llkk.cc/',
      'https://hub.fastgit.org/', 'https://gh-proxy.org/', 'https://proxy.ghproxy.cn/',
      'https://ghp.li/', 'https://ghproxy.my/', 'https://download.fastgit.org/',
      'https://ghfile.geeknote.cn/',
    ];
    const WEB_MIRRORS = [
      'bgithub.xyz', 'kkgithub.com', 'gitclone.com', 'github.ur1.fun',
      'github.com.cnpmjs.org', 'ghfast.top', 'github.moeyy.xyz', 'gitcode.net',
      'hub.fastgit.xyz', 'bgithub.me', 'hub.gitmirror.com', 'u2g.apskun.com',
    ];
    // v0.1.5：高校/云厂商 GitHub Release 镜像（白名单制，只对 releases/download 链接有效）
    const RELEASE_MIRRORS = [
      'https://mirrors.tuna.tsinghua.edu.cn/github-release/',
      'https://mirrors.aliyun.com/github/releases/',
      'https://mirrors.ustc.edu.cn/github-release/',
      'https://mirrors.bfsu.edu.cn/github-release/',
    ];

    function isWebPage(url) {
      const page = /^https?:\/\/(www\.)?github\.com\//i.test(url);
      const download = /releases\/download|\/archive\/|\.git($|\?|#)|raw\.githubusercontent\.com/i.test(url);
      return page && !download;
    }

    function convert(raw) {
      let url = String(raw || '').trim();
      if (!url) return { links: [], kind: '' };
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      if (isWebPage(url)) {
        const rest = url.replace(/^https?:\/\/(www\.)?github\.com\/?/i, '');
        return { kind: '网页浏览 · 镜像域名', links: WEB_MIRRORS.map((m) => 'https://' + m + '/' + rest) };
      }
      const links = DL_PREFIXES.map((p) => p + url);
      if (/github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(url)) {
        const rest = url.replace(/^https?:\/\/(www\.)?github\.com\//i, '');
        links.push(...RELEASE_MIRRORS.map((p) => p + rest));
      }
      return { kind: '文件下载 · 加速前缀', links };
    }

    const CSS = `
.mg-wrap{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.mg-btn{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);cursor:pointer;font-size:12px;line-height:1.4}
.mg-btn:hover{border-color:var(--dsw-alias-brand-primary)}
.mg-btn:disabled{opacity:.5;cursor:not-allowed}
.mg-run{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.mg-panel{width:100%;margin-top:6px;padding:9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.mg-inputrow{display:flex;gap:6px;align-items:center}
.mg-input{flex:1;min-width:0;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:12px}
.mg-kind{margin:7px 0 5px;font-size:11px;color:var(--dsw-alias-label-secondary)}
.mg-list{max-height:230px;overflow:auto;display:flex;flex-direction:column;gap:3px}
.mg-row{display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:5px;background:var(--dsw-alias-bg-layer-1)}
.mg-row.mg-best{outline:1px solid var(--dsw-alias-state-success-primary)}
.mg-link{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);text-decoration:none;font-size:11px}
.mg-link:hover{color:var(--dsw-alias-brand-primary);text-decoration:underline}
.mg-ms{flex:none;min-width:64px;text-align:right;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.mg-ms.mg-fast{color:var(--dsw-alias-state-success-primary);font-weight:600}
.mg-ms.mg-bad{color:var(--dsw-alias-state-error-primary)}
.mg-copy{flex:none;padding:2px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:5px;background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer;font-size:11px}
.mg-copy:hover{border-color:var(--dsw-alias-brand-primary)}
.mg-tip{margin-top:6px;font-size:11px;color:var(--dsw-alias-label-secondary)}
`;

    function Panel() {
      const [open, setOpen] = useState(false);
      const [value, setValue] = useState('');
      const [copied, setCopied] = useState('');
      const [testing, setTesting] = useState(false);
      const [test, setTest] = useState(null); // Host 返回的测速结果
      const [err, setErr] = useState('');

      const result = useMemo(() => convert(value), [value]);

      const copy = useCallback(async (url) => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(url);
          setTimeout(() => setCopied(''), 1200);
        } catch {
          setCopied('');
        }
      }, []);

      // 输入变化时清掉旧测速结果，避免张冠李戴
      const onChange = (e) => { setValue(e.target.value); setTest(null); setErr(''); };

      const runTest = useCallback(async () => {
        if (!value.trim() || testing) return;
        setTesting(true); setErr(''); setTest(null);
        try {
          const resp = await fetch('/mirror-go/speedtest?url=' + encodeURIComponent(value.trim()) + '&timeout=8', { cache: 'no-store' });
          const data = await resp.json();
          if (!resp.ok || data.error) throw new Error(data.error || ('HTTP ' + resp.status));
          setTest(data);
        } catch (e) {
          setErr('测速失败：' + (e && e.message ? e.message : String(e)));
        } finally {
          setTesting(false);
        }
      }, [value, testing]);

      // 有测速结果时按「通的在前、耗时升序」排序展示；否则按候选池原顺序只拼链接
      const rows = useMemo(() => {
        if (test && test.results) {
          return test.results.slice().sort((a, b) => (Number(b.ok) - Number(a.ok)) || ((a.ms || 0) - (b.ms || 0)));
        }
        return result.links.map((url) => ({ url, ok: null, ms: null, fastest: false, label: '' }));
      }, [test, result]);

      return h('div', { className: 'mg-wrap' },
        h('style', null, CSS),
        h('button', {
          className: 'mg-btn', type: 'button',
          'aria-expanded': open,
          onClick: () => setOpen((v) => !v),
        }, '⚡ 镜速转换'),
        h('span', null, '粘贴 GitHub 链接，测速后一键复制最快镜像'),
        open && h('div', { className: 'mg-panel' },
          h('div', { className: 'mg-inputrow' },
            h('input', {
              className: 'mg-input', type: 'text',
              placeholder: 'https://github.com/user/repo',
              value: value,
              onChange: onChange,
            }),
            h('button', {
              className: 'mg-btn mg-run', type: 'button',
              disabled: !value.trim() || testing,
              onClick: runTest,
            }, testing ? '测速中…' : '测速'),
          ),
          result.links.length > 0 && h('div', { className: 'mg-kind' },
            result.kind + ' · 共 ' + result.links.length + ' 条'
            + (test ? (test.github_site && test.github_site.reachable ? ' · 原站 ' + test.github_site.ms + 'ms' : ' · 原站不可达') : '')),
          err && h('div', { className: 'mg-tip' }, err),
          h('div', { className: 'mg-list' },
            rows.map((row, i) => {
              const msText = row.ok === null ? '' : (row.ok ? (row.ms + 'ms' + (row.fastest ? ' ★' : '')) : '超时');
              const cls = 'mg-row' + (row.fastest ? ' mg-best' : '');
              const mcls = 'mg-ms' + (row.fastest ? ' mg-fast' : '') + (row.ok === false ? ' mg-bad' : '');
              return h('div', { className: cls, key: row.url + i },
                h('a', {
                  className: 'mg-link', href: row.url, target: '_blank',
                  rel: 'noopener noreferrer', title: row.url,
                }, (row.fastest ? '★ ' : '') + row.url),
                msText ? h('span', { className: mcls }, msText) : null,
                h('button', {
                  className: 'mg-copy', type: 'button',
                  onClick: () => copy(row.url),
                }, copied === row.url ? '已复制' : '复制'),
              );
            }),
          ),
          h('div', { className: 'mg-tip' },
            test
              ? (test.fastest ? '★ 为最快可用镜像，已按耗时排序。测速在本机本地进行，不经过云端。' : '全部镜像不可用（原站' + (test.github_site && test.github_site.reachable ? '可访问，说明这些镜像当前网络下不通' : '也不可达') + '）。')
              : '点「测速」在本机并发实测，按耗时排序并标出最快 ★；不测速则按候选顺序显示。'),
        ),
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        return ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            { name: 'conversation.composer.dock', id: 'mirror-go', order: 50 },
            Panel,
          ),
          'mirror-go: composer dock',
        );
      },
    };
  },
});
