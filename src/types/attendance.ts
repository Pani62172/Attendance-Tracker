export type AttendanceStatus = 'attended' | 'missed' | 'cancelled';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  default_target_percentage: number;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  user_id: string;
  name: string;
  code: string | null;
  target_percentage: number;
  initial_attended: number;
  initial_missed: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface AttendanceLog {
  id: string;
  user_id: string;
  subject_id: string;
  session_date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note: string | null;
  created_at: string;
}

export type StandingStatus = 'no_classes' | 'safe' | 'borderline' | 'below_target';

export interface SubjectAttendanceAggregate {
  subject_id: string;
  attended: number;
  missed: number;
  cancelled: number;
  conducted: number;
  target_percentage: number;
  percentage: number | null;
}

export interface SubjectStats {
  subjectId: string;
  attended: number;
  missed: number;
  cancelled: number;
  conducted: number;
  targetPercentage: number;
  percentage: number | null;
  standing: StandingStatus;
  canSkip: number;
  mustAttend: number | null;
  isTargetReachable: boolean;
}

export interface OverallStats {
  totalSubjects: number;
  subjectsBelowTarget: number;
  attended: number;
  missed: number;
  cancelled: number;
  conducted: number;
  percentage: number | null;
}

export interface CreateSubjectInput {
  name: string;
  code?: string | null;
  target_percentage?: number;
  initial_attended?: number;
  initial_missed?: number;
}

export interface UpdateSubjectInput {
  name?: string;
  code?: string | null;
  target_percentage?: number;
  initial_attended?: number;
  initial_missed?: number;
  is_archived?: boolean;
}

export interface CreateLogInput {
  subject_id: string;
  session_date: string;
  status: AttendanceStatus;
  note?: string | null;
}
