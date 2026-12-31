import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { StartButtons } from '../../src/ui/StartButtons';
import { SaveError } from '../../src/ui/SaveError';

const copies = { keep: vi.fn(), open: vi.fn(), keepIncompatible: vi.fn(), recover: vi.fn() };
const props = { play: vi.fn(), retryRead: vi.fn(), restart: vi.fn(), copies };

test('title offers the appropriate recovery and copy choices for each slot', () => {
  const saved = renderToStaticMarkup(<StartButtons {...props} slot="saved" />);
  expect(saved).toContain('Продовжити');
  expect(saved).toContain('Відкрити копію');
  const mixed = renderToStaticMarkup(<StartButtons {...props} slot="mixed" />);
  expect(mixed).toContain('Зберегти несумісну копію');
  expect(mixed).toContain('Залишити гру');
  const corrupt = renderToStaticMarkup(<StartButtons {...props} slot="corrupt" />);
  expect(corrupt).toContain('Почати заново');
  expect(corrupt).toContain('Зберегти копію');
});

test('failed saves offer a copy and the appropriate recovery action', () => {
  const actions = { retry: vi.fn(), exportSave: vi.fn() };
  const failed = renderToStaticMarkup(<SaveError {...actions} />);
  expect(failed).toContain('Спробувати ще раз');
  expect(failed).toContain('Експортувати копію');
  const conflict = renderToStaticMarkup(<SaveError {...actions} conflict />);
  expect(conflict).toContain('Перезавантажити');
  expect(conflict).not.toContain('Спробувати ще раз');
});
