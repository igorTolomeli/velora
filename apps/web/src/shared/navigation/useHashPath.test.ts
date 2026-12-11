import { describe, expect, it } from 'vitest';
import { parseHashLocation } from './useHashPath';

describe('parseHashLocation', () => {
  it('splits the path from the query string', () => {
    const location = parseHashLocation('/redefinir-senha?token=abc%2Fdef');
    expect(location.path).toBe('/redefinir-senha');
    expect(location.params.get('token')).toBe('abc/def');
  });

  it('defaults to the root path', () => {
    expect(parseHashLocation('').path).toBe('/');
    expect(parseHashLocation('?x=1').path).toBe('/');
    expect(parseHashLocation('/agenda').params.size).toBe(0);
  });
});
