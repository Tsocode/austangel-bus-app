import { usePathname, useRouter } from 'expo-router';

import { SettingsButton } from '@/components/ui/SettingsButton';

jest.mock('expo-router', () => ({
  usePathname: jest.fn(),
  useRouter: jest.fn(),
}));
jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: () => 'dark',
}));

describe('Settings shortcut', () => {
  const push = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useRouter).mockReturnValue({ push } as ReturnType<typeof useRouter>);
  });

  it('is hidden on the Settings screen', () => {
    jest.mocked(usePathname).mockReturnValue('/settings');

    expect(SettingsButton({})).toBeNull();
  });

  it('navigates to Settings from another screen', () => {
    jest.mocked(usePathname).mockReturnValue('/explore');

    const toolbar = SettingsButton({});
    const settingsButton = toolbar?.props.children[1];
    expect(settingsButton.props.accessibilityLabel).toBe('Open settings');
    settingsButton.props.onPress();
    expect(push).toHaveBeenCalledWith('/settings');
  });
});
