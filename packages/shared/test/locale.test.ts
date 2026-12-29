import { describe, expect, it } from 'vitest';
import { directionOf, otherLocale } from '../src/index';

describe('locale', () => {
  it('maps each language to its direction', () => {
    expect(directionOf('ar')).toBe('rtl');
    expect(directionOf('en')).toBe('ltr');
  });

  it('toggles between Arabic and English', () => {
    expect(otherLocale('ar')).toBe('en');
    expect(otherLocale('en')).toBe('ar');
  });
});
