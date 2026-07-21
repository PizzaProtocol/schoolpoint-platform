import React from 'react';
import SchoolIcon from '@mui/icons-material/School';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import StarIcon from '@mui/icons-material/Star';
import PersonIcon from '@mui/icons-material/Person';
import ImportExportIcon from '@mui/icons-material/ImportExport';
import AssessmentIcon from '@mui/icons-material/Assessment';
import AddIcon from '@mui/icons-material/Add';
import BallotIcon from '@mui/icons-material/Ballot';
import LibraryAddIcon from '@mui/icons-material/LibraryAdd';
import QuestionAnswerIcon from '@mui/icons-material/QuestionAnswer';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { QuickActionIcon as IconKey } from '../config/quick-actions.types';

const ICON_MAP: Record<IconKey, React.ComponentType<{ sx?: object }>> = {
  [IconKey.SCHOOL]: SchoolIcon,
  [IconKey.SUBJECT]: MenuBookIcon,
  [IconKey.PROGRAM]: StarIcon,
  [IconKey.USER]: PersonIcon,
  [IconKey.IMPORT]: ImportExportIcon,
  [IconKey.EXPORT]: AssessmentIcon,
  [IconKey.ADD]: AddIcon,
  [IconKey.GRADE_LEVEL]: BallotIcon,
  [IconKey.QUIZ]: LibraryAddIcon,
  [IconKey.QUESTION]: QuestionAnswerIcon,
  [IconKey.VERIFIED_USER]: VerifiedUserIcon,
};

interface QuickActionIconProps {
  iconKey: IconKey;
  sx?: object;
}

export const QuickActionIconResolver: React.FC<QuickActionIconProps> = ({ iconKey, sx }) => {
  const Icon = ICON_MAP[iconKey];
  if (!Icon) return null;
  return <Icon sx={sx} />;
};
