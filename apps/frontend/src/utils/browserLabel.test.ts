import { expect, it } from 'vitest';

import { browserLabel } from './browserLabel';

it.each([
  ['Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36', 'Chrome 131'],
  ['Mozilla/5.0 Chrome/131.0 Safari/537.36 Edg/130.0', 'Edge 130'],
  ['Mozilla/5.0 Gecko/20100101 Firefox/133.0', 'Firefox 133'],
  ['Mozilla/5.0 AppleWebKit/605 Version/18.1 Safari/605.1.15', 'Safari 18'],
  ['curl/8', null],
])('names the browser in %s', (userAgent, label) => {
  expect(browserLabel(userAgent)).toBe(label);
});
