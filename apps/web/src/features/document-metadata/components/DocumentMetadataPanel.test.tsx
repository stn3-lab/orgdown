import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { readDocumentMetadata } from '@orgdown/orgdown-core';
import DocumentMetadataPanel from './DocumentMetadataPanel';

describe('DocumentMetadataPanel', () => {
  it('edits a known keyword in place and sends only its source line', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn(() => true);
    const metadata = readDocumentMetadata(
      ['#+TITLE: A document', '#+AUTHOR: San', '', '* Notes', ':PROPERTIES:', ':ID: one', ':END:'].join(
        '\n',
      ),
    );

    render(
      <DocumentMetadataPanel
        metadata={metadata}
        display="structured"
        onChange={onChange}
        onReveal={vi.fn()}
      />,
    );

    const author = screen.getByRole('textbox', { name: '编辑 AUTHOR' });
    expect(author).toHaveValue('San');
    await user.clear(author);
    await user.type(author, 'Ada{Enter}');

    expect(onChange).toHaveBeenCalledWith(1, 'Ada');
    expect(screen.getByRole('textbox', { name: '编辑 ID' })).toHaveValue('one');
  });

  it('keeps duplicate properties distinct and editable', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn(() => true);
    const metadata = readDocumentMetadata(
      ['* One', ':PROPERTIES:', ':ID: first', ':ID: second', ':END:'].join('\n'),
    );

    render(
      <DocumentMetadataPanel
        metadata={metadata}
        display="structured"
        onChange={onChange}
      />,
    );

    const ids = screen.getAllByRole('textbox', { name: '编辑 ID' });
    expect(ids.map((input) => (input as HTMLInputElement).value)).toEqual(['first', 'second']);

    await user.clear(ids[1] as HTMLElement);
    await user.type(ids[1] as HTMLElement, 'changed{Enter}');

    expect(onChange).toHaveBeenCalledWith(3, 'changed');
  });

  it('shows unknown drawers as source instead of inventing fields', () => {
    const metadata = readDocumentMetadata(
      ['* One', ':CUSTOM:', ':WHATEVER: kept', ':END:'].join('\n'),
    );

    render(<DocumentMetadataPanel metadata={metadata} display="structured" />);

    expect(screen.getAllByText(':CUSTOM:')[0]?.closest('details')).not.toHaveAttribute('open');
    expect(screen.getByText(':WHATEVER: kept')).toBeInTheDocument();
    expect(screen.getByText(':END:')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('uses source as the whole reading when the workspace asks for it', () => {
    const metadata = readDocumentMetadata('#+AUTHOR: San');

    render(
      <DocumentMetadataPanel
        metadata={metadata}
        display="source"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText('#+AUTHOR: San')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '编辑 AUTHOR' })).not.toBeInTheDocument();
  });

  it('shows repeated keys as repeated source-shaped rows without categories', () => {
    const metadata = readDocumentMetadata(
      [
        '#+AUTHOR: San',
        '#+LATEX_HEADER: \\usepackage{bookmark}',
        '#+LATEX_HEADER: \\usepackage{xeCJK}',
      ].join('\n'),
    );

    render(<DocumentMetadataPanel metadata={metadata} display="structured" />);

    expect(screen.getByText('#+AUTHOR:')).toBeInTheDocument();
    expect(screen.getAllByText('#+LATEX_HEADER:')).toHaveLength(2);
    expect(screen.queryByText('身份')).not.toBeInTheDocument();
    expect(screen.queryByText('导出与排版')).not.toBeInTheDocument();
  });

  it('keeps comments and switched-off directives visible beside their line numbers', () => {
    const metadata = readDocumentMetadata(
      [
        '# ------------------- export start -------------------',
        '# show export options',
        '# #+STARTUP: overview',
        '#+AUTHOR: San',
      ].join('\n'),
    );

    render(<DocumentMetadataPanel metadata={metadata} display="structured" />);

    expect(screen.queryByText('注释与停用项')).not.toBeInTheDocument();
    expect(screen.getByText('# show export options')).toBeInTheDocument();
    expect(screen.getByText('# #+STARTUP: overview')).toBeInTheDocument();
    expect(screen.getByText('L1')).toBeInTheDocument();
    expect(screen.getByText('L3')).toBeInTheDocument();
  });

  it('names where a new document field will be written', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn(() => 1);
    const metadata = readDocumentMetadata(['#+AUTHOR: San', '', '* Notes'].join('\n'));

    render(
      <DocumentMetadataPanel
        metadata={metadata}
        display="structured"
        onAdd={onAdd}
      />,
    );

    await user.click(screen.getByRole('button', { name: '添加字段' }));
    expect(screen.getByText('写入文件头')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: '字段名' }), 'language');
    await user.type(screen.getByRole('textbox', { name: '字段值' }), 'en');
    await user.click(screen.getByRole('button', { name: '添加' }));

    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'document' }),
      'language',
      'en',
    );
  });

  it('switches the local reading between fields and exact source', async () => {
    const user = userEvent.setup();
    const metadata = readDocumentMetadata('#+AUTHOR: San');

    render(
      <DocumentMetadataPanel
        metadata={metadata}
        display="structured"
        onChange={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: '源码' }));

    expect(screen.getByText('#+AUTHOR: San')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '编辑 AUTHOR' })).not.toBeInTheDocument();
  });
});
