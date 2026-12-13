import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@material-ui/core';
import { CodingSpecFieldComponent } from './CodingSpecField';
import { CodingSpec } from '../../spec';

// カタログの代役。実際の RHDH のトピック (Resource / spec.type: topic) と同じ形
const ent = (name: string, system: string, topic: string) => ({
  metadata: {
    name,
    description: `Kafka トピック: ${topic}`,
    annotations: { 'openmetadata/explore-url': `http://om/topic/external-shop-cluster-kafka-x%3A9094.${topic}` },
  },
  spec: { type: 'topic', system },
});
jest.mock('./useTopicEntities', () => ({
  useTopicEntities: () => ({
    loading: false,
    entities: [
      ent('shop-asite-orders-in', 'a-cluster', 'orders-in'),
      ent('shop-asite-orders-up', 'a-cluster', 'orders-up'),
      ent('shop-bsite-orders-in', 'b-cluster', 'orders-in'),
    ],
  }),
}));

// フォームのかわりに、値を持つだけの入れ物。入力欄は、formData と onChange だけで動く。
const Host = ({ initial }: { initial?: CodingSpec }) => {
  const [v, setV] = useState<CodingSpec | undefined>(initial);
  const props = { formData: v, onChange: setV, formContext: { formData: { spec_name: 'reward', system_name: 'a-cluster' } } } as any;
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
    expect(pre).toContain('FR-2');
    expect(pre).toContain('compareTo');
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

  it('offers only the topics of the chosen cluster type, and adds a receive topic as a chip', () => {
    render(<Host />);
    const sel = screen.getByLabelText('receive_topic_add') as HTMLSelectElement;
    const options = Array.from(sel.options).map(o => o.value).filter(Boolean);
    expect(options).toEqual(['orders-in', 'orders-up']);            // b-cluster の重複は出ない
    fireEvent.change(sel, { target: { value: 'orders-in' } });
    expect(document.querySelector('pre')!.textContent).toContain('consumes:\n    - topic: "orders-in"');
    expect(Array.from((screen.getByLabelText('receive_topic_add') as HTMLSelectElement).options).map(o => o.value)).not.toContain('orders-in');
    fireEvent.click(screen.getByLabelText('remove orders-in'));
    expect(document.querySelector('pre')!.textContent).not.toContain('consumes:');
  });

  it('marks a typed send topic as new, and an existing one as existing', () => {
    render(<Host />);
    const input = screen.getByLabelText('send_topic');
    fireEvent.change(input, { target: { value: 'reward-events' } });
    expect(screen.getByText('新しいトピックとして作成します')).toBeTruthy();
    expect(document.querySelector('pre')!.textContent).toContain('produces:\n    - topic: "reward-events"\n      create: true');
    fireEvent.change(input, { target: { value: 'orders-up' } });
    expect(screen.getByText('登録済みのトピックを使います')).toBeTruthy();
    expect(document.querySelector('pre')!.textContent).toContain('create: false');
  });

  it('rejects an invalid send topic name', () => {
    render(<Host />);
    fireEvent.change(screen.getByLabelText('send_topic'), { target: { value: 'Bad Name' } });
    expect(screen.getAllByText(/小文字の英数字/).length).toBeGreaterThan(0);
  });

  it('adds and removes requirement rows', () => {
    render(<Host />);
    expect(screen.queryByLabelText('functional_requirement_2')).toBeNull();
    fireEvent.click(screen.getByText('＋ 要件を追加'));
    fireEvent.change(screen.getByLabelText('functional_requirement_1'), { target: { value: '要件 A' } });
    fireEvent.change(screen.getByLabelText('functional_requirement_2'), { target: { value: '要件 B' } });
    const pre = document.querySelector('pre')!.textContent!;
    expect(pre).toContain('id: FR-1');
    expect(pre).toContain('id: FR-2');
    fireEvent.click(screen.getByLabelText('remove requirement 1'));
    expect(document.querySelector('pre')!.textContent).toContain('text: "要件 B"');
    expect(screen.queryByLabelText('functional_requirement_2')).toBeNull();
  });
});
