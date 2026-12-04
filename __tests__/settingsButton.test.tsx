import { usePathname, useRouter } from 'expo-router';

import { SettingsButton } from '@/components/ui/SettingsButton';

jest.mock('expo-router', () => ({
  usePathname: jest.fn(),
  useRouter: jest.fn(),
}));
jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: () => 'dark',
}));

describe('School service switch shortcut', () => {
  const push = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useRouter).mockReturnValue({ push } as ReturnType<typeof useRouter>);
  });

  it('is hidden on the Settings screen', () => {
    jest.mocked(usePathname).mockReturnValue('/settings');

    expect(SettingsButton({})).toBeNull();
  });

  it('keeps service switching while leaving Settings to the tab bar', () => {
    jest.mocked(usePathname).mockReturnValue('/explore');

    const switchButton = SettingsButton({});
    expect(switchButton?.props.accessibilityLabel).toBe('Switch service');
    switchButton?.props.onPress();
    expect(push).toHaveBeenCalledWith('/(auth)/select-service');
  });
});
