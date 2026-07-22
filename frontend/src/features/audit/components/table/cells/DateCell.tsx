import React from 'react';
import { Typography } from '@mui/material';
import { useLanguage } from '../../../../../app/providers/LanguageProvider';

interface DateCellProps {
  occurredAt: string;
}

function formatDate(iso: string, locale: string): string {
  const d = new Date(iso);
  return d.toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DateCell: React.FC<DateCellProps> = ({ occurredAt }) => {
  const { language } = useLanguage();
  const locale = language === 'RU' ? 'ru-RU' : 'en-US';
  return <Typography variant="body2">{formatDate(occurredAt, locale)}</Typography>;
};
