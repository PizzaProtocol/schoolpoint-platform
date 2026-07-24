import { useEducationSystemBootstrap } from '../hooks/useEducationSystemBootstrap';
import { useEducationSystemSync } from '../../sidebar/hooks/useEducationSystemSync';

export const EducationSystemBootstrap: React.FC = () => {
  useEducationSystemBootstrap();
  useEducationSystemSync();
  return null;
};
