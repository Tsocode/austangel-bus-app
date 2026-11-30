import { Checkin } from '@/models/checkin';

export function schoolStudentKey(parentId: string, childId: string): string {
  return JSON.stringify([parentId, childId]);
}

export function latestSchoolCheckins(checkins: Checkin[]): Map<string, Checkin> {
  const latest = new Map<string, Checkin>();
  for (const checkin of checkins) {
    const key = schoolStudentKey(checkin.parentId, checkin.childId);
    const previous = latest.get(key);
    if (!previous || checkin.timestamp >= previous.timestamp) latest.set(key, checkin);
  }
  return latest;
}
