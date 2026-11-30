import { Checkin } from '@/models/checkin';
import { latestSchoolCheckins, schoolStudentKey } from '@/utils/schoolCheckins';

test('keeps the latest check-in separate for children with the same ID under different parents', () => {
  const base: Checkin = {
    id: 'checkin',
    tripId: 'trip',
    busId: 'bus',
    childId: 'child',
    parentId: 'parent-a',
    type: 'boarded',
    timestamp: 10,
    recordedBy: 'driver',
  };
  const newer = { ...base, id: 'newer', type: 'dropped' as const, timestamp: 20 };
  const otherParent = { ...base, id: 'other', parentId: 'parent-b', timestamp: 15 };
  const latest = latestSchoolCheckins([newer, otherParent, base]);

  expect(latest.get(schoolStudentKey('parent-a', 'child'))).toEqual(newer);
  expect(latest.get(schoolStudentKey('parent-b', 'child'))).toEqual(otherParent);
});
