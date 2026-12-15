/**
 * 镜速 MirrorGo — Client 半：在输入框停靠区提供一个常驻小面板。
 * 粘贴 GitHub 链接 → 即时拼出所有镜像地址 → 点击即复制。
 *
 * 纯前端拼接转换（和 assets/scripts/gh-mirror.py 的 convert() 同规则），
 * 不联网、不测速、不依赖 Python：这一步只负责「给出链接」，秒出。
 * 真正本地并发测速仍由技能脚本完成（在对话里说「测速」即可）。
 */
window.__ModuleLoader__.load({
  id: 'mirror-go',
  factory(require) {
    const React = require('react');
    const { useState, useMemo, useCallback } = React;
    const h = React.createElement;

    // 与 gh-mirror.py 保持同一份候选池（顺序也一致）。只增不删。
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
        return {
          kind: '网页浏览 · 镜像域名',
          links: WEB_MIRRORS.map((m) => 'https://' + m + '/' + rest),
        };
      }
      return {
        kind: '文件下载 · 加速前缀',
        links: DL_PREFIXES.map((p) => p + url),
      };
    }

    const CSS = `
.mg-wrap{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.mg-btn{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);cursor:pointer;font-size:12px;line-height:1.4}
.mg-btn:hover{border-color:var(--dsw-alias-brand-primary)}
.mg-btn:disabled{opacity:.5;cursor:not-allowed}
.mg-panel{width:100%;margin-top:6px;padding:9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.mg-input{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:12px}
.mg-kind{margin:7px 0 5px;font-size:11px;color:var(--dsw-alias-label-secondary)}
.mg-list{max-height:190px;overflow:auto;display:flex;flex-direction:column;gap:3px}
.mg-row{display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:5px;background:var(--dsw-alias-bg-layer-1)}
.mg-link{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);text-decoration:none;font-size:11px}
.mg-link:hover{color:var(--dsw-alias-brand-primary);text-decoration:underline}
.mg-copy{flex:none;padding:2px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:5px;background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer;font-size:11px}
.mg-copy:hover{border-color:var(--dsw-alias-brand-primary)}
.mg-tip{margin-top:6px;font-size:11px;color:var(--dsw-alias-label-secondary)}
`;

    function Panel() {
      const [open, setOpen] = useState(false);
      const [value, setValue] = useState('');
      const [copied, setCopied] = useState('');

      const result = useMemo(() => convert(value), [value]);

      const copy = useCallback(async (url) => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(url);
          setTimeout(() => setCopied(''), 1200);
        } catch {
          // 剪贴板不可用时退回让用户手动复制：点链接选中文本
          setCopied('');
        }
      }, []);

      return h('div', { className: 'mg-wrap' },
        h('style', null, CSS),
        h('button', {
          className: 'mg-btn', type: 'button',
          'aria-expanded': open,
          onClick: () => setOpen((v) => !v),
        }, '⚡ 镜速转换'),
        h('span', null, '粘贴 GitHub 链接，一键复制镜像'),
        open && h('div', { className: 'mg-panel' },
          h('input', {
            className: 'mg-input', type: 'text',
            placeholder: 'https://github.com/user/repo',
            value: value,
            onChange: (e) => setValue(e.target.value),
          }),
          result.links.length > 0 && h('div', { className: 'mg-kind' },
            result.kind + ' · 共 ' + result.links.length + ' 条'),
          h('div', { className: 'mg-list' },
            result.links.map((url, i) =>
              h('div', { className: 'mg-row', key: url + i },
                h('a', {
                  className: 'mg-link', href: url, target: '_blank',
                  rel: 'noopener noreferrer', title: url,
                }, url),
                h('button', {
                  className: 'mg-copy', type: 'button',
                  onClick: () => copy(url),
                }, copied === url ? '已复制' : '复制'),
              ),
            ),
          ),
          h('div', { className: 'mg-tip' },
            '这里只拼链接、不测速；想知道哪条真正最快，在对话里说「测速」并贴链接即可。'),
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
