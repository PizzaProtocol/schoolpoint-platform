import React from 'react';
import { TableRow, TableCell, IconButton } from '@mui/material';
import { ChevronRight } from '@mui/icons-material';
import type { AuditEventDto } from '../../api/models/AuditEventDto';
import { SeverityCell } from './cells/SeverityCell';
import { CategoryCell } from './cells/CategoryCell';
import { ResourceCell } from './cells/ResourceCell';
import { EventCell } from './cells/EventCell';
import { ActorCell } from './cells/ActorCell';
import { DateCell } from './cells/DateCell';
import { StatusCell } from './cells/StatusCell';

interface AuditTableRowProps {
  event: AuditEventDto;
  onClick: (event: AuditEventDto) => void;
}

export const AuditTableRow: React.FC<AuditTableRowProps> = ({ event, onClick }) => {
  return (
    <TableRow
      hover
      sx={{ cursor: 'pointer', '&:last-child td': { border: 0 } }}
      onClick={() => onClick(event)}
    >
      <TableCell sx={{ width: 90 }}>
        <SeverityCell riskLevel={event.riskLevel} />
      </TableCell>
      <TableCell sx={{ width: 130 }}>
        <CategoryCell category={event.category} />
      </TableCell>
      <TableCell sx={{ width: 110 }}>
        <ResourceCell resourceType={event.resourceType} />
      </TableCell>
      <TableCell sx={{ width: 180 }}>
        <EventCell eventType={event.eventType} />
      </TableCell>
      <TableCell sx={{ width: 160 }}>
        <ActorCell actor={event.actor} actorType={event.actorType} actorDisplay={event.actorDisplay} />
      </TableCell>
      <TableCell sx={{ width: 140 }}>
        <DateCell occurredAt={event.occurredAt} />
      </TableCell>
      <TableCell sx={{ width: 60, textAlign: 'center' }}>
        <StatusCell result={event.result} />
      </TableCell>
      <TableCell sx={{ width: 60 }}>
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); onClick(event); }}>
          <ChevronRight fontSize="small" />
        </IconButton>
      </TableCell>
    </TableRow>
  );
};
