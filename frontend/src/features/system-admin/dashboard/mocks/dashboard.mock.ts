import type {
  DashboardData,
} from '../types/dashboard.types';

const now = new Date();

const hoursAgo = (n: number): string => {
  const d = new Date(now);
  d.setHours(d.getHours() - n);
  return d.toISOString();
};

const minutesAgo = (n: number): string => {
  const d = new Date(now);
  d.setMinutes(d.getMinutes() - n);
  return d.toISOString();
};

const generateActivityData = (days: number): { date: string; value: number }[] =>
  Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (days - 1 - i));
    return {
      date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      value: Math.floor(800 + Math.random() * 2000),
    };
  });

export const kpiData: DashboardData['kpi'] = [
  { label: 'Users', value: '12,548', hint: '+83 today', icon: 'group', trend: 'up' },
  { label: 'Schools', value: '48', hint: 'Across 12 regions', icon: 'school', trend: 'up' },
  { label: 'Materials', value: '3,291', hint: '+142 this week', icon: 'menu_book', trend: 'up' },
  { label: 'Active Users', value: '8,104', hint: '64.6% of total', icon: 'person', trend: 'neutral' },
];

export const healthData: DashboardData['health'] = [
  { label: 'Backend API', status: 'HEALTHY', icon: 'cloud', description: '99.9% uptime' },
  { label: 'Database', status: 'HEALTHY', icon: 'storage', description: '12ms avg latency' },
  { label: 'SMTP', status: 'DEGRADED', icon: 'mail', description: '45s delivery delay' },
  { label: 'Storage', status: 'HEALTHY', icon: 'folder', description: '72% capacity used' },
  { label: 'Redis', status: 'HEALTHY', icon: 'dns', description: '2ms avg latency' },
  { label: 'Background Jobs', status: 'HEALTHY', icon: 'assignment', description: '3 jobs in queue' },
];

export const eventsData: DashboardData['events'] = [
  { id: '1', timestamp: hoursAgo(1), severity: 'HIGH', component: 'SMTP', description: 'Email delivery delayed — queue at 1,247 messages' },
  { id: '2', timestamp: hoursAgo(3), severity: 'MEDIUM', component: 'Storage', description: 'CDN purge rate limited' },
  { id: '3', timestamp: hoursAgo(5), severity: 'LOW', component: 'Background Jobs', description: 'Report generation took 2.3× longer than expected' },
  { id: '4', timestamp: hoursAgo(8), severity: 'CRITICAL', component: 'Database', description: 'Connection pool reached 85% capacity' },
  { id: '5', timestamp: hoursAgo(12), severity: 'MEDIUM', component: 'Backend API', description: 'P99 latency spiked to 1.8s for /api/v1/sync' },
  { id: '6', timestamp: hoursAgo(18), severity: 'HIGH', component: 'Redis', description: 'Cache eviction rate exceeded 10%' },
  { id: '7', timestamp: hoursAgo(24), severity: 'LOW', component: 'Backend API', description: 'Deprecated endpoint /api/v1/legacy called 342 times' },
  { id: '8', timestamp: hoursAgo(30), severity: 'MEDIUM', component: 'SMTP', description: 'Bounce rate at 2.3% for campaign emails' },
  { id: '9', timestamp: hoursAgo(42), severity: 'HIGH', component: 'Storage', description: 'Upload throughput dropped to 45 MB/s' },
  { id: '10', timestamp: hoursAgo(56), severity: 'LOW', component: 'Background Jobs', description: 'Scheduled cleanup job completed with warnings' },
];

export const supportData: DashboardData['support'] = [
  { label: 'New Requests', count: 18, icon: 'new_releases', color: '#3B82F6' },
  { label: 'In Progress', count: 7, icon: 'sync', color: '#F59E0B' },
  { label: 'Waiting For User', count: 12, icon: 'schedule', color: '#8B5CF6' },
  { label: 'Low Ratings', count: 3, icon: 'star_rate', color: '#EF4444' },
];

export const activityData: DashboardData['activity'] = [
  { id: 'users', label: 'Active Users', data: generateActivityData(30) },
  { id: 'requests', label: 'API Requests', data: generateActivityData(30) },
  { id: 'errors', label: 'Errors', data: generateActivityData(30) },
];

export const actionsData: DashboardData['actions'] = [
  { id: '1', adminName: 'John Smith', action: 'Blocked User', target: 'jane.doe@school.edu', timestamp: minutesAgo(5) },
  { id: '2', adminName: 'Sarah Chen', action: 'Approved Registration', target: 'Springfield High', timestamp: minutesAgo(18) },
  { id: '3', adminName: 'Mike Johnson', action: 'Changed System Config', target: 'SMTP provider', timestamp: minutesAgo(42) },
  { id: '4', adminName: 'Emily Davis', action: 'Assigned Role', target: 'Teacher — John Smith', timestamp: hoursAgo(1) },
  { id: '5', adminName: 'John Smith', action: 'Created Announcement', target: 'Maintenance on Saturday', timestamp: hoursAgo(2) },
  { id: '6', adminName: 'Sarah Chen', action: 'Exported Analytics', target: 'Monthly report Q1', timestamp: hoursAgo(3) },
  { id: '7', adminName: 'Mike Johnson', action: 'Updated Permission', target: 'Content moderation', timestamp: hoursAgo(5) },
  { id: '8', adminName: 'Emily Davis', action: 'Deleted Account', target: 'spam@example.com', timestamp: hoursAgo(8) },
];

export const dashboardMock: DashboardData = {
  kpi: kpiData,
  health: healthData,
  events: eventsData,
  support: supportData,
  activity: activityData,
  actions: actionsData,
};
