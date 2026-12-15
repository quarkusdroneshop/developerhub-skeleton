// TechDocs を GitHub の Markdown の見た目に寄せる CSS。
// mkdocs の extra_css は、この RHDH の TechDocs の画面で捨てられる (標準の main.css だけが残る) ため、
// TechDocs の画面 (shadow DOM) が出たときに、ここから差し込む。
export const TECHDOCS_GITHUB_CSS = `
/* TechDocs を GitHub の Markdown の見た目に寄せる (見出しの階層を、大きさと下線で区別する)。
   ライト/ダークの両方で読めるよう、色は、テーマの色を引き継ぎ、線と背景は半透明にする。 */
.md-typeset {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", "Hiragino Kaku Gothic ProN", "Hiragino Sans", Meiryo, Helvetica, Arial, sans-serif;
  font-size: 16px !important;
  line-height: 1.6 !important;
  word-wrap: break-word;
}
.md-typeset h1, .md-typeset h2, .md-typeset h3,
.md-typeset h4, .md-typeset h5, .md-typeset h6 {
  font-weight: 600 !important;
  line-height: 1.25 !important;
  margin: 24px 0 16px !important;
  color: inherit !important;
  letter-spacing: 0 !important;
}
.md-typeset h1 { font-size: 2em !important; padding-bottom: .3em; border-bottom: 1px solid rgba(128, 128, 128, .4); }
.md-typeset h2 { font-size: 1.5em !important; padding-bottom: .3em; border-bottom: 1px solid rgba(128, 128, 128, .4); }
.md-typeset h3 { font-size: 1.25em !important; }
.md-typeset h4 { font-size: 1em !important; }
.md-typeset h5 { font-size: .875em !important; }
.md-typeset h6 { font-size: .85em !important; opacity: .7; }
.md-typeset p, .md-typeset ul, .md-typeset ol, .md-typeset blockquote, .md-typeset table, .md-typeset pre { margin-top: 0; margin-bottom: 16px; }
.md-typeset a { text-decoration: none; }
.md-typeset a:hover { text-decoration: underline; }
.md-typeset hr { height: .25em; padding: 0; margin: 24px 0; background-color: rgba(128, 128, 128, .3); border: 0; }
.md-typeset blockquote { padding: 0 1em; border-left: .25em solid rgba(128, 128, 128, .5); opacity: .85; }
.md-typeset :not(pre) > code { padding: .2em .4em; font-size: 85%; background: rgba(128, 128, 128, .2); border-radius: 6px; }
.md-typeset pre { margin-top: 0; margin-bottom: 16px; }
.md-typeset table:not([class]) { display: block; width: max-content; max-width: 100%; overflow: auto; border-collapse: collapse; font-size: 1em; box-shadow: none; }
.md-typeset table:not([class]) th, .md-typeset table:not([class]) td { padding: 6px 13px; border: 1px solid rgba(128, 128, 128, .4); }
.md-typeset table:not([class]) th { font-weight: 600; background: rgba(128, 128, 128, .12); }
.md-typeset table:not([class]) tr:nth-child(2n) td { background: rgba(128, 128, 128, .08); }
.md-typeset li + li { margin-top: .25em; }
`;

const STYLE_ID = 'datamesh-techdocs-github';

const inject = () => {
  document.querySelectorAll('[data-testid="techdocs-native-shadowroot"]').forEach(host => {
    const root = host.shadowRoot;
    if (root && !root.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = TECHDOCS_GITHUB_CSS;
      root.appendChild(style);
    }
  });
};

export const startTechDocsStyle = () => {
  if (typeof document === 'undefined' || (window as any).__datameshTechDocsStyle) return;
  (window as any).__datameshTechDocsStyle = true;
  let timer: number | undefined;
  new MutationObserver(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(inject, 100);
  }).observe(document.body, { childList: true, subtree: true });
};
