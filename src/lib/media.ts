import campusFacultyBuildingImg from '../assets/images/campus_faculty_building_1794428718479.jpg';
import heroNigerianCampusImg from '../assets/images/hero_nigerian_campus_1794428717056.jpg';
import libraryStudentsAbujaImg from '../assets/images/library_students_abuja_1794428717988.jpg';
import nigerianStudentResearcherImg from '../assets/images/nigerian_student_researcher_1794428719416.jpg';
import tourEngineeringLabImg from '../assets/images/tour_engineering_lab_1795239246039.jpg';
import tourLectureAuditoriumImg from '../assets/images/tour_lecture_auditorium_1795239245396.jpg';
import tourSportsComplexImg from '../assets/images/tour_sports_complex_1795239246052.jpg';
import tourStudentQuadImg from '../assets/images/tour_student_quad_1795239244862.jpg';

export const MEDIA_ASSETS = {
  campusBuilding: campusFacultyBuildingImg,
  heroCampus: heroNigerianCampusImg,
  libraryStudents: libraryStudentsAbujaImg,
  studentResearcher: nigerianStudentResearcherImg,
  tourEngineeringLab: tourEngineeringLabImg,
  tourLectureAuditorium: tourLectureAuditoriumImg,
  tourSportsComplex: tourSportsComplexImg,
  tourStudentQuad: tourStudentQuadImg,
} as const;

const LEGACY_FILENAME_MAP: Record<string, string> = {
  'campus_faculty_building_1794428718479.jpg': campusFacultyBuildingImg,
  'hero_nigerian_campus_1794428717056.jpg': heroNigerianCampusImg,
  'library_students_abuja_1794428717988.jpg': libraryStudentsAbujaImg,
  'nigerian_student_researcher_1794428719416.jpg': nigerianStudentResearcherImg,
  'tour_engineering_lab_1795239246039.jpg': tourEngineeringLabImg,
  'tour_lecture_auditorium_1795239245396.jpg': tourLectureAuditoriumImg,
  'tour_sports_complex_1795239246052.jpg': tourSportsComplexImg,
  'tour_student_quad_1795239244862.jpg': tourStudentQuadImg,
};

/**
 * Resolves image URLs for both dev and production Vite builds.
 * Remaps any legacy unbundled `/src/assets/images/...` paths (including records
 * already persisted in localStorage or Supabase) to Vite-bundled asset URLs.
 */
export function resolveImageUrl(
  url?: string | null,
  fallback: string = MEDIA_ASSETS.campusBuilding
): string {
  const trimmed = (url || '').trim();
  if (!trimmed) {
    return fallback;
  }

  for (const [filename, bundledUrl] of Object.entries(LEGACY_FILENAME_MAP)) {
    if (trimmed === filename || trimmed.endsWith(`/${filename}`)) {
      return bundledUrl;
    }
  }

  return trimmed;
}
