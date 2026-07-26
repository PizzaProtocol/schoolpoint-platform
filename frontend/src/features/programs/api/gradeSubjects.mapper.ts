import type { GradeSubjectResponse } from './gradeSubjects.dto';
import type { GradeSubject, GradeSubjectWithCurriculum } from '../types/GradeSubject';

function toBase(r: GradeSubjectResponse) {
  return {
    id: r.id,
    programId: r.programId,
    subjectId: r.subjectId,
    subjectName: r.subjectName,
    gradeId: r.gradeId,
    gradeName: r.gradeName,
    topicCount: undefined as number | undefined,
    currentVersion: r.currentVersion,
    publishedVersion: r.publishedVersion,
    createdAt: r.createdAt,
  };
}

export function toGradeSubject(r: GradeSubjectResponse): GradeSubject {
  return toBase(r);
}

export function toGradeSubjectWithCurriculum(r: GradeSubjectResponse): GradeSubjectWithCurriculum {
  return {
    ...toBase(r),
    curricula: r.curricula ?? [],
    description: r.description,
    code: r.code,
    title: r.title,
    sortOrder: r.sortOrder,
    updatedAt: r.updatedAt,
    version: r.version,
  };
}
