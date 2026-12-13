import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@material-ui/core';
import { CodingSpecFieldComponent } from './CodingSpecField';
import { CodingSpec } from '../../spec';

// フォームのかわりに、値を持つだけの入れ物。入力欄は、formData と onChange だけで動く。
const Host = ({ initial }: { initial?: CodingSpec }) => {
  const [v, setV] = useState<CodingSpec | undefined>(initial);
  const props = { formData: v, onChange: setV, formContext: { formData: { spec_name: 'reward' } } } as any;
  return (
    <ThemeProvider theme={createTheme()}>
      <CodingSpecFieldComponent {...props} />
    </ThemeProvider>
  );
};

describe('CodingSpecFieldComponent', () => {
  it('shows all sections and an empty-input warning at first', () => {
    render(<Host />);
    expect(screen.getByText('何を作りますか')).toBeTruthy();
    expect(screen.getByText('条件')).toBeTruthy();
    expect(screen.getByText('具体例を 1 つ')).toBeTruthy();
    expect(screen.getByText(/空欄があると/)).toBeTruthy();
    expect(screen.getAllByText(/未入力/).length).toBeGreaterThanOrEqual(6);
  });

  it('fills every required field with the example button and updates the preview', () => {
    render(<Host />);
    fireEvent.click(screen.getByText('記入例を入れる'));
    expect(screen.queryByText(/空欄があると/)).toBeNull();
    expect(screen.queryAllByText(/^未入力/)).toHaveLength(0);
    const pre = document.querySelector('pre')!.textContent!;
    expect(pre).toContain('feature: "reward"');
    expect(pre).toContain('リワードポイント');
    expect(pre).toContain('invariants: []');
  });

  it('reflects typed text in the preview and adds an invariant', () => {
    render(<Host />);
    fireEvent.change(screen.getByLabelText('invalid_input_handling'), { target: { value: 'null は付与なし' } });
    expect(document.querySelector('pre')!.textContent).toContain('invariants:\n  - "null は付与なし"');
  });

  it('clears everything', () => {
    render(<Host />);
    fireEvent.click(screen.getByText('記入例を入れる'));
    fireEvent.click(screen.getByText('クリア'));
    expect(screen.getByText(/空欄があると/)).toBeTruthy();
  });

  it('lets the user write a custom violation handling', () => {
    render(<Host />);
    fireEvent.change(screen.getByLabelText('on_violation'), { target: { value: '__custom__' } });
    const input = screen.getByPlaceholderText(/保留にして/);
    fireEvent.change(input, { target: { value: '保留にする' } });
    expect(document.querySelector('pre')!.textContent).toContain('on_violation: "保留にする"');
  });
});
