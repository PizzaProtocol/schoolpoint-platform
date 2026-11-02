import React, { useState } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Stack,
  ToggleButtonGroup,
  ToggleButton,
  Paper,
  Grid,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import FolderIcon from '@mui/icons-material/Folder';
import AudiotrackIcon from '@mui/icons-material/Audiotrack';
import VideocamIcon from '@mui/icons-material/Videocam';
import ImageIcon from '@mui/icons-material/Image';
import GridViewIcon from '@mui/icons-material/GridView';
import StorageIcon from '@mui/icons-material/Storage';
import DescriptionIcon from '@mui/icons-material/Description';
import ViewListIcon from '@mui/icons-material/ViewList';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useNavigate } from 'react-router-dom';

type ViewMode = 'grid' | 'list';

const folders = [
  {
    title: 'Изображения',
    path: '/system/media/images',
    icon: <ImageIcon sx={{ fontSize: 40 }} />,
    listIcon: <ImageIcon />,
    color: '#4a90e2',
  },
  {
    title: 'Аудио',
    path: '/system/media/audio',
    icon: <AudiotrackIcon sx={{ fontSize: 40 }} />,
    listIcon: <AudiotrackIcon />,
    color: '#e67e22',
  },
  {
    title: 'Видео',
    path: '/system/media/video',
    icon: <VideocamIcon sx={{ fontSize: 40 }} />,
    listIcon: <VideocamIcon />,
    color: '#27ae60',
  },

  {
    title: 'Документы упражнений',
    path: '/system/media/exercise-documents',
    icon: <DescriptionIcon sx={{ fontSize: 40 }} />,
    listIcon: <DescriptionIcon />,
    color: '#e74c3c',
  },
  {
    title: 'Хранилище на диске',
    path: '/system/media/storage',
    icon: <StorageIcon sx={{ fontSize: 40 }} />,
    listIcon: <StorageIcon />,
    color: '#00bcd4',
  },
];

export const MediaManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    return (localStorage.getItem('media_folders_view_mode') as ViewMode) || 'grid';
  });

  const handleViewChange = (_: React.MouseEvent<HTMLElement>, nextView: ViewMode | null) => {
    if (nextView !== null) {
      setViewMode(nextView);
      localStorage.setItem('media_folders_view_mode', nextView);
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 3 }}>
        <Typography variant="h4">Управление медиа</Typography>

        <ToggleButtonGroup
          value={viewMode}
          exclusive
          onChange={handleViewChange}
          size="small"
          aria-label="view mode"
        >
          <ToggleButton value="grid" aria-label="grid view">
            <GridViewIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="list" aria-label="list view">
            <ViewListIcon fontSize="small" />
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {viewMode === 'grid' ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 3, justifyContent: 'start' }}>
          {folders.map((f) => (
            <Card
                key={f.path}
                sx={{
                  cursor: 'pointer',
                  borderRadius: 2,
                  height: '100%',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': {
                    transform: 'translateY(-2px)',
                    boxShadow: 6,
                  },
                }}
                onClick={() => navigate(f.path)}
              >
                <CardContent sx={{ textAlign: 'center', color: f.color, py: 4 }}>
                  <Stack direction="row" justifyContent="center" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                    <FolderIcon sx={{ fontSize: 64 }} />
                    {f.icon}
                  </Stack>
                  <Typography variant="h6" sx={{ mt: 1, color: 'text.primary' }}>
                    {f.title}
                  </Typography>
                </CardContent>
              </Card>
            ))}
        </Box>
      ) : (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <List disablePadding>
            {folders.map((f, index) => (
              <ListItemButton
                key={f.path}
                divider={index < folders.length - 1}
                onClick={() => navigate(f.path)}
                sx={{
                  py: 2,
                  px: 3,
                  '&:hover': {
                    bgcolor: 'action.hover',
                  },
                }}
              >
                <ListItemIcon sx={{ color: f.color, minWidth: 44 }}>
                  <FolderIcon sx={{ fontSize: 32 }} />
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Typography variant="subtitle1" fontWeight={500}>
                      {f.title}
                    </Typography>
                  }
                  secondary={f.path}
                />
                <ChevronRightIcon color="action" />
              </ListItemButton>
            ))}
          </List>
        </Paper>
      )}
    </Box>
  );
};
