import { render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import OrgCode from './OrgCode';

describe('OrgCode', () => {
  it('shows the characters as written when the block names no language', () => {
    const { container } = render(<OrgCode code={'# nothing to read here'} language="text" />);

    expect(container.querySelector('code')?.textContent).toBe('# nothing to read here');
    expect(container.querySelector('span')).toBeNull();
  });

  it('draws the code once its grammar is here, without changing a character', async () => {
    const code = 'const x = "hi";';
    const { container } = render(<OrgCode code={code} language="js" />);

    await waitFor(() => {
      expect(container.querySelector('.text-syntax-keyword')).not.toBeNull();
    });
    expect(container.querySelector('code')?.textContent).toBe(code);
    expect(container.querySelector('.text-syntax-keyword')?.textContent).toBe('const');
  });
});
