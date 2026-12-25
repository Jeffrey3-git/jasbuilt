import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Markdown } from '../src/components/ui/Markdown';
import { MarkdownField } from '../src/components/ui/MarkdownField';
import { insertCode, plainText } from '../src/lib/markdown';

describe('Markdown', () => {
  it('formats text, keeps line breaks and highlights code', async () => {
    const { container } = render(
      <Markdown>{'# Title\n\nOne\n**two** and `inline`\n\n```js\nconst a = 1;\n```\n\n| A |\n|---|\n| b |'}</Markdown>
    );
    expect(await screen.findByRole('heading', { name: 'Title', level: 3 })).toBeInTheDocument();
    expect(container.querySelector('br')).not.toBeNull();
    expect(screen.getByText('two').tagName).toBe('STRONG');
    expect(screen.getByText('const')).toHaveClass('hljs-keyword');
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('never runs HTML, unsafe links or outside pictures', async () => {
    const { container } = render(
      <Markdown>
        {'<img src=x onerror=alert(1)><script>alert(1)</script>\n\n[bad](javascript:alert(1)) [good](https://example.com) ![a cat](https://example.com/cat.png)'}
      </Markdown>
    );
    const good = await screen.findByRole('link', { name: 'good' });
    expect(good).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(container.querySelector('img, script, iframe')).toBeNull();
    expect(screen.getByText('bad').getAttribute('href') || '').not.toMatch(/javascript/i);
    expect(container).toHaveTextContent('a cat');
  });
});

describe('MarkdownField', () => {
  const Field = () => {
    const [value, setValue] = React.useState('');
    return <MarkdownField aria-label="Body" maxLength={500} value={value} onChange={setValue} />;
  };

  it('inserts a code block and previews it', async () => {
    render(<Field />);
    expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
    const box = screen.getByLabelText('Body');
    fireEvent.change(box, { target: { value: 'let x' } });
    box.setSelectionRange(0, 5);
    fireEvent.click(screen.getByRole('button', { name: 'Code block' }));
    expect(box).toHaveValue('```\nlet x\n```\n');

    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect((await screen.findByRole('button', { name: 'Copy code' })).parentElement.querySelector('code')).toHaveClass('hljs');
    fireEvent.click(screen.getByRole('button', { name: 'Write' }));
    expect(screen.getByLabelText('Body')).toHaveValue('```\nlet x\n```\n');
  });
});

describe('text helpers', () => {
  it('strips Markdown for previews but leaves ordinary text alone', () => {
    expect(plainText('# Hi\n\n- **bold** and *soft*\n- [link](https://a.b)\n\n```js\nlet a = b * c * d;\n```')).toBe(
      'Hi bold and soft link let a = b * c * d;'
    );
    expect(plainText('my_file_name.js costs 5 * 3')).toBe('my_file_name.js costs 5 * 3');
    expect(plainText()).toBe('');
  });

  it('puts code on its own lines', () => {
    const { text, selection } = insertCode('Try this', 8, 8);
    expect(text).toBe('Try this\n```\n\n```\n');
    expect(selection).toEqual([13, 13]);
  });
});
