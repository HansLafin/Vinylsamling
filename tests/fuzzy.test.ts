import { describe, expect, it } from 'vitest';
import { fuzzyMatch } from '../src/lib/fuzzy';

describe('stavfelstolerant sökning', () => {
  const yes: [string, string, string][] = [
    ['acdc', 'AC/DC', 'Back in Black'],
    ['ac/dc', 'AC/DC', 'Back in Black'],
    ['kizzworld', 'KISS', 'KISSWORLD: The Best of KISS'],
    ['tonårsdrömmar lp', 'Noice', 'Tonårsdrömmar'],
    ['beatels', 'The Beatles', 'Abbey Road'],
    ['Abey Road', 'The Beatles', 'Abbey Road'],
    ['abbey road beatles', 'The Beatles', 'Abbey Road'],
    ['nebraska springsteen', 'Bruce Springsteen', 'Nebraska'],
    ['pet shop', 'Pet Shop Boys', 'Behaviour'],
    ['behavior', 'Pet Shop Boys', 'Behaviour'],
    ['springstein', 'Bruce Springsteen', 'Nebraska'],
  ];
  for (const [q, a, t] of yes) it(`${q} hittar ${a} – ${t}`, () => expect(fuzzyMatch(q, a, t)).toBe(true));

  const no: [string, string, string][] = [
    ['abba', 'The Beatles', 'Abbey Road'],
    ['kiss', 'Pet Shop Boys', 'Please'],
    ['nebraska', 'Noice', 'Tonårsdrömmar'],
  ];
  for (const [q, a, t] of no) it(`${q} hittar inte ${a} – ${t}`, () => expect(fuzzyMatch(q, a, t)).toBe(false));
});
