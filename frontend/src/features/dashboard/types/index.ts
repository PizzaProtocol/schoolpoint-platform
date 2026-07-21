export interface AdminDashboardStats {
  subjects: number;
  gradeLevels: number;
  quizzes: number;
  questions: number;
  schools: number;
  activeUsers: number;
}

export interface ContentItem {
  id: number;
  title: string;
  type: 'subject' | 'grade-level' | 'topic' | 'question-bank';
  itemCount?: number;
}

export interface RecentActivity {
  id: number;
  action: string;
  target: string;
  initiator: string;
  timestamp: string;
}

export interface SystemHealthBrief {
  component: string;
  status: 'UP' | 'DOWN' | 'WARNING';
}
