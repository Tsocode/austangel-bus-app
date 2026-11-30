const SchoolIndex = require('../app/(tabs)/index').default;
const { Redirect } = require('expo-router');

test('school entry opens the real home screen instead of sample activity', () => {
  const element = SchoolIndex();
  expect(element.type).toBe(Redirect);
  expect(element.props.href).toBe('/(tabs)/home');
});
