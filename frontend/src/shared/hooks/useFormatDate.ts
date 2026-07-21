import { useLanguage } from '../../app/providers/LanguageProvider';
import { formatDate, type DateInput } from '../utils/date-utils';

export const useFormatDate = () => {
  const { language } = useLanguage();

  return (dateString: DateInput): string =>
    formatDate(dateString, language);
};
