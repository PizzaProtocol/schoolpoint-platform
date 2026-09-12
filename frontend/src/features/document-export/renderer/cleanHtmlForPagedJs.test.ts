import { describe, it, expect } from 'vitest';
import {
  cleanHtmlForPagedJs,
  cleanEmptyDomNodes,
  cleanLeadingEmptyNodes,
} from './cleanHtmlForPagedJs';

describe('cleanHtmlForPagedJs', () => {
  it('removes empty paragraphs <p><br></p>', () => {
    const html = '<p><br></p><p><br></p><h1>Title</h1>';
    const result = cleanHtmlForPagedJs(html);
    expect(result).toBe('<h1>Title</h1>');
  });

  it('removes completely empty paragraphs <p></p>', () => {
    const html = '<p></p><p></p><p>Content</p>';
    const result = cleanHtmlForPagedJs(html);
    expect(result).toBe('<p>Content</p>');
  });

  it('removes empty divs <div><br></div>', () => {
    const html = '<div><br></div><div>Content</div>';
    const result = cleanHtmlForPagedJs(html);
    expect(result).toBe('<div>Content</div>');
  });

  it('removes leading <br> tags', () => {
    const html = '<br><br><h1>Title</h1>';
    const result = cleanHtmlForPagedJs(html);
    expect(result).toBe('<h1>Title</h1>');
  });

  it('removes trailing <br> tags', () => {
    const html = '<p>Content</p><br><br>';
    const result = cleanHtmlForPagedJs(html);
    expect(result).toBe('<p>Content</p>');
  });

  it('preserves non-empty content', () => {
    const html = '<h1>Title</h1><p>Paragraph</p>';
    const result = cleanHtmlForPagedJs(html);
    expect(result).toBe('<h1>Title</h1><p>Paragraph</p>');
  });

  it('handles nested empty elements', () => {
    const html = '<p><br></p><div><br></div><span> </span><p>Real content</p>';
    const result = cleanHtmlForPagedJs(html);
    expect(result).toBe('<p>Real content</p>');
  });

  it('handles whitespace-only content', () => {
    const html = '   \n   <p>Content</p>   \n   ';
    const result = cleanHtmlForPagedJs(html);
    expect(result).toBe('<p>Content</p>');
  });
});

describe('cleanEmptyDomNodes', () => {
  it('removes empty paragraphs from DOM', () => {
    const div = document.createElement('div');
    div.innerHTML = '<p><br></p><p></p><p>Content</p>';
    cleanEmptyDomNodes(div);
    expect(div.innerHTML).toBe('<p>Content</p>');
  });

  it('removes empty divs without class from DOM', () => {
    const div = document.createElement('div');
    div.innerHTML = '<div><br></div><div>Content</div>';
    cleanEmptyDomNodes(div);
    expect(div.innerHTML).toBe('<div>Content</div>');
  });

  it('preserves divs with class names', () => {
    const div = document.createElement('div');
    div.innerHTML = '<div class="question"><br></div>';
    cleanEmptyDomNodes(div);
    expect(div.innerHTML).toBe('<div class="question"><br></div>');
  });
});

describe('cleanLeadingEmptyNodes', () => {
  it('removes empty nodes before the title', () => {
    const article = document.createElement('article');
    article.innerHTML = '<p><br></p><p></p><h1 class="document-title">Title</h1>';
    cleanLeadingEmptyNodes(article);
    expect(article.children.length).toBe(1);
    expect(article.children[0].className).toBe('document-title');
  });

  it('stops at the first non-empty element', () => {
    const article = document.createElement('article');
    article.innerHTML = '<h1 class="document-title">Title</h1><p>Content</p>';
    cleanLeadingEmptyNodes(article);
    expect(article.children.length).toBe(2);
  });
});
