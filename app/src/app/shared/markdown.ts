/** Minimal, safe Markdown for our own legal texts: # headings, paragraphs, - lists, **bold**, [links](https://…). */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text: string, url: string) =>
      /^(https?:|mailto:|\/)/.test(url) ? `<a href="${url}" rel="noopener" target="_blank">${text}</a>` : text);
}

export function renderMarkdown(src: string): string {
  const out: string[] = [];
  let list: string[] | null = null;
  const flush = () => { if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; } };
  for (const block of src.replace(/\r/g, '').split(/\n{2,}/)) {
    for (const line of block.split('\n')) {
      const h = /^(#{1,3})\s+(.*)$/.exec(line);
      const li = /^[-*]\s+(.*)$/.exec(line);
      if (h) { flush(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); }
      else if (li) { (list ??= []).push(`<li>${inline(li[1])}</li>`); }
      else if (line.trim()) { flush(); out.push(`<p>${inline(line)}</p>`); }
    }
    flush();
  }
  return out.join('');
}
