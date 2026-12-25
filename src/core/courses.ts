// All openings that can be learned: one file each in src/data/lessons/.
import { readCourse, type Course, type CourseData, type CourseGroup } from './lessons';

const GROUPS: readonly CourseGroup[] = ['white', 'black-e4', 'black-d4'];

/** By group, and in a group the most played opening first. */
export function inOrder(courses: readonly Course[]): Course[] {
  return [...courses].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || b.share - a.share);
}

const files = import.meta.glob<CourseData>('../data/lessons/*.json', { eager: true, import: 'default' });

export const COURSES: readonly Course[] = inOrder(Object.values(files).map(readCourse));
