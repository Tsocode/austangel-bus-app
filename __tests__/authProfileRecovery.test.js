const React = require('react');
const { onAuthStateChanged } = require('firebase/auth');
const { auth } = require('../services/firebase');
const { getUserProfile, updateUserPreferredService, waitForSignupProfileSetup } = require('../services/firestore/users');
const { AuthProvider } = require('../providers/AuthProvider');

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn() }));
jest.mock('../services/firebase', () => ({ auth: { currentUser: null } }));
jest.mock('../services/firestore/users', () => ({
  getUserProfile: jest.fn(),
  updateUserPreferredService: jest.fn(),
  waitForSignupProfileSetup: jest.fn(),
}));

const user = { uid: 'user-1', email: 'user@example.test' };
const profile = { id: user.uid, role: 'driver', primaryService: 'school' };

function setup(existingProfile = null) {
  const setProfile = jest.fn();
  const setStatus = jest.fn();
  const setPrimaryService = jest.fn();
  let onUserChanged;
  auth.currentUser = user;
  waitForSignupProfileSetup.mockResolvedValue();
  onAuthStateChanged.mockImplementation((_, callback) => {
    onUserChanged = callback;
    return jest.fn();
  });
  jest.spyOn(React, 'useState')
    .mockReturnValueOnce([user, jest.fn()])
    .mockReturnValueOnce([existingProfile, setProfile])
    .mockReturnValueOnce(['loading', setStatus])
    .mockReturnValueOnce(['school', setPrimaryService]);
  jest.spyOn(React, 'useRef')
    .mockReturnValueOnce({ current: null })
    .mockReturnValueOnce({ current: false })
    .mockReturnValueOnce({ current: 0 });
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => { effect(); });
  jest.spyOn(React, 'useCallback').mockImplementation((callback) => callback);
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const provider = AuthProvider({ children: null });
  return { setProfile, setStatus, setPrimaryService, onUserChanged: (next) => onUserChanged(next), value: provider.props.value };
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('a failed or missing profile does not authorize or create a guessed profile', async () => {
  getUserProfile.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(null);
  const { setProfile, setStatus, value } = setup();

  await value.reloadProfile();
  await value.reloadProfile();

  expect(setStatus.mock.calls.filter(([status]) => status === 'profile-error')).toHaveLength(2);
  expect(setStatus).not.toHaveBeenCalledWith('authorized');
  expect(setProfile).toHaveBeenLastCalledWith(null);
  expect(updateUserPreferredService).not.toHaveBeenCalled();
});

test('retry authorizes with the actual profile once the read succeeds', async () => {
  getUserProfile.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(profile);
  const { setProfile, setStatus, value } = setup();

  await value.reloadProfile();
  await value.reloadProfile();

  expect(setStatus).toHaveBeenLastCalledWith('authorized');
  expect(setProfile).toHaveBeenLastCalledWith(profile);
});

test('reload restores the saved service preference without changing the role scope', async () => {
  getUserProfile.mockResolvedValueOnce({ ...profile, preferredService: 'travel' });
  const { setPrimaryService, setProfile, value } = setup();

  await value.reloadProfile();

  expect(setPrimaryService).toHaveBeenCalledWith('travel');
  expect(setProfile).toHaveBeenCalledWith({ ...profile, preferredService: 'travel' });
  expect(profile.primaryService).toBe('school');
});

test('an old profile request cannot overwrite a newer sign-in', async () => {
  let resolveOld;
  getUserProfile
    .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
    .mockResolvedValueOnce(profile);
  const { setProfile, setStatus, onUserChanged } = setup();
  onUserChanged(user);
  await Promise.resolve();
  auth.currentUser = null;
  onUserChanged(null);
  auth.currentUser = user;
  onUserChanged(user);
  await new Promise((resolve) => setTimeout(resolve, 0));
  resolveOld({ ...profile, role: 'parent' });
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(setProfile).toHaveBeenLastCalledWith(profile);
  expect(setStatus).toHaveBeenLastCalledWith('authorized');
});

test('a failed service update does not switch the local profile', async () => {
  updateUserPreferredService.mockRejectedValueOnce(new Error('offline'));
  const { setProfile, setPrimaryService, value } = setup(profile);

  await expect(value.switchService('travel')).rejects.toThrow('offline');
  expect(setProfile).not.toHaveBeenCalled();
  expect(setPrimaryService).not.toHaveBeenCalled();
});

test('a successful service switch changes only the preference, preserving the role scope', async () => {
  updateUserPreferredService.mockResolvedValueOnce(undefined);
  const { setProfile, setPrimaryService, value } = setup(profile);

  await value.switchService('travel');

  expect(updateUserPreferredService).toHaveBeenCalledWith(user.uid, 'travel');
  expect(setPrimaryService).toHaveBeenCalledWith('travel');
  expect(setProfile).toHaveBeenCalledWith(expect.any(Function));
  const updateProfile = setProfile.mock.calls[0][0];
  expect(updateProfile(profile)).toEqual({ ...profile, preferredService: 'travel' });
  expect(profile.primaryService).toBe('school');
});

test('concurrent service switches are rejected while the first save is pending', async () => {
  let completeSave;
  updateUserPreferredService.mockImplementationOnce(() => new Promise((resolve) => { completeSave = resolve; }));
  const { value, setProfile, setPrimaryService } = setup(profile);

  const firstSwitch = value.switchService('travel');
  await Promise.resolve();
  await expect(value.switchService('school')).rejects.toThrow('A service change is already in progress.');
  expect(updateUserPreferredService).toHaveBeenCalledTimes(1);
  expect(setProfile).not.toHaveBeenCalled();
  expect(setPrimaryService).not.toHaveBeenCalled();

  completeSave();
  await firstSwitch;
  expect(setPrimaryService).toHaveBeenCalledWith('travel');
});
