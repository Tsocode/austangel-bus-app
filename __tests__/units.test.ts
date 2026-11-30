import { formatDistance, formatSpeed } from '@/utils/units';

test('formats route distance and live speed in the selected units', () => {
  expect(formatDistance(500, 'km')).toBe('500 m');
  expect(formatDistance(1609.344, 'mi')).toBe('1.0 mi');
  expect(formatDistance(100, 'mi')).toBe('328 ft');
  expect(formatSpeed(100, 'km')).toBe('100 km/h');
  expect(formatSpeed(100, 'mi')).toBe('62 mph');
  expect(formatDistance(-1, 'km')).toBe('Unavailable');
});
