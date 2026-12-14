import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('renders headings, paragraphs, lists, bold and links, escaping HTML', () => {
    const html = renderMarkdown('# Title\n\nHello **world** <b>x</b>\n\n- one\n- [two](https://example.com)');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<p>Hello <strong>world</strong> &lt;b&gt;x&lt;/b&gt;</p>');
    expect(html).toContain('<ul><li>one</li><li><a href="https://example.com" rel="noopener" target="_blank">two</a></li></ul>');
  });
  it('drops javascript links', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('javascript:');
  });
});
