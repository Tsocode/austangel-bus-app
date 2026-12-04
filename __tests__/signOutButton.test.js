const React = require('react');
const { Alert } = require('react-native');
const { useRouter } = require('expo-router');
const { signOut } = require('firebase/auth');
const { SignOutButton } = require('../components/ui/SignOutButton');

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('firebase/auth', () => ({ signOut: jest.fn() }));
jest.mock('../services/firebase', () => ({ auth: { id: 'auth' } }));
jest.mock('../hooks/useColorScheme', () => ({ useColorScheme: () => 'light' }));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('signs out and returns to login', async () => {
  const replace = jest.fn();
  jest.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
    if (title === 'Sign out?') buttons?.find((button) => button.text === 'Sign out')?.onPress?.();
  });
  useRouter.mockReturnValue({ replace });
  jest.spyOn(React, 'useState').mockReturnValue([false, jest.fn()]);
  signOut.mockResolvedValue();

  await SignOutButton().props.onPress();

  expect(signOut).toHaveBeenCalledWith({ id: 'auth' });
  expect(replace).toHaveBeenCalledWith('/(auth)/login');
});

test('shows an error and stays on the page if sign-out fails', async () => {
  const replace = jest.fn();
  jest.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
    if (title === 'Sign out?') buttons?.find((button) => button.text === 'Sign out')?.onPress?.();
  });
  useRouter.mockReturnValue({ replace });
  jest.spyOn(React, 'useState').mockReturnValue([false, jest.fn()]);
  const alert = jest.spyOn(Alert, 'alert');
  signOut.mockRejectedValue(new Error('Network error'));

  await SignOutButton().props.onPress();

  expect(replace).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledWith('Could not sign out', 'Network error');
});
