export type HealthStatus = 'UP' | 'WARNING' | 'DOWN';

export interface HealthComponent {
  component: string;
  status: HealthStatus;
}

export interface SystemHealth {
  status: HealthStatus;
  components: HealthComponent[];
}
