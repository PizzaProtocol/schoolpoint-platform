import React from 'react';
import { Box, Paper, Stack, Typography } from '@mui/material';
import { useLanguage } from '../../app/providers/LanguageProvider';
import { LoadErrorState } from '../design-system/components/LoadErrorState';
import { EmptyState, LoadingState } from '../design-system/components/States';
import { useTranslation } from '../i18n/useTranslation';
import { formatDateTime } from '../utils/date-utils';
import type { AuditEventDto, ChangeEntry } from '../../features/audit/api/models/AuditEventDto';
import { useAuditTimeline } from './useAuditTimeline';

interface AuditTimelineProps {
  resourceType: string;
  resourceId: string | number;
}

const renderChangeValue = (entry: ChangeEntry): string => {
  if (entry.type === 'UPDATE') {
    return `${entry.oldValue ?? ''} → ${entry.newValue ?? ''}`;
  }
  return entry.value ?? entry.oldValue ?? entry.newValue ?? '';
};

const AuditTimelineEvent: React.FC<{ event: AuditEventDto; locale: string }> = ({
  event,
  locale,
}) => {
  const { t } = useTranslation();
  const actor =
    event.actorDisplay ??
    event.actor?.displayName ??
    event.actor?.username ??
    t('audit.system');
  const action = event.eventDisplayName ?? event.eventType;
  const changes = event.changeSet?.length ? event.changeSet : null;

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        gap={2}
        flexWrap="wrap"
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
          {action}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {actor} · {formatDateTime(event.occurredAt, locale)}
        </Typography>
      </Stack>
      {event.summary ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {event.summary}
        </Typography>
      ) : null}
      {changes ? (
        <Box sx={{ mt: 1.5 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
            {t('audit.timeline.changes')}
          </Typography>
          <Stack spacing={0.5} sx={{ mt: 0.5 }}>
            {changes.map((entry, index) => (
              <Typography key={`${entry.label}-${index}`} variant="body2" component="div">
                {entry.label}: {renderChangeValue(entry)}
              </Typography>
            ))}
          </Stack>
        </Box>
      ) : null}
    </Paper>
  );
};

export const AuditTimeline: React.FC<AuditTimelineProps> = ({ resourceType, resourceId }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = language === 'RU' ? 'ru-RU' : 'en-US';
  const { data, isLoading, isError, error, refetch } = useAuditTimeline(resourceType, resourceId);

  if (isLoading) {
    return <LoadingState />;
  }

  if (isError) {
    return (
      <LoadErrorState
        error={error}
        label={t('audit.timeline.loadFailed')}
        onRetry={() => void refetch()}
      />
    );
  }

  const events = data?.content ?? [];

  if (events.length === 0) {
    return (
      <EmptyState
        title={t('audit.timeline.emptyTitle')}
        description={t('audit.timeline.emptyDesc')}
      />
    );
  }

  return (
    <Stack spacing={1.5}>
      {events.map((event) => (
        <AuditTimelineEvent key={event.id} event={event} locale={locale} />
      ))}
    </Stack>
  );
};
