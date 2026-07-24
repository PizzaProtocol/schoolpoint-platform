import type { SvgIconComponent } from '@mui/icons-material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import PeopleIcon from '@mui/icons-material/People';
import SecurityIcon from '@mui/icons-material/Security';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import SettingsIcon from '@mui/icons-material/Settings';
import SchoolIcon from '@mui/icons-material/School';
import BallotIcon from '@mui/icons-material/Ballot';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import CategoryIcon from '@mui/icons-material/Category';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import GradingIcon from '@mui/icons-material/Grading';
import StarIcon from '@mui/icons-material/Star';
import LocationCityIcon from '@mui/icons-material/LocationCity';
import SignpostIcon from '@mui/icons-material/Signpost';
import AnalyticsIcon from '@mui/icons-material/Analytics';
import ManageSearchIcon from '@mui/icons-material/ManageSearch';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import QuizIcon from '@mui/icons-material/Quiz';
import TopicIcon from '@mui/icons-material/Topic';
import LayersIcon from '@mui/icons-material/Layers';
import AutoStoriesIcon from '@mui/icons-material/AutoStories';
import FitnessCenterIcon from '@mui/icons-material/FitnessCenter';
import ScienceIcon from '@mui/icons-material/Science';
import LibraryMusicIcon from '@mui/icons-material/LibraryMusic';
import PersonIcon from '@mui/icons-material/Person';
import ImageIcon from '@mui/icons-material/Image';
import VideocamIcon from '@mui/icons-material/Videocam';
import GraphicEqIcon from '@mui/icons-material/GraphicEq';
import EditIcon from '@mui/icons-material/Edit';
import RateReviewIcon from '@mui/icons-material/RateReview';
import PublishIcon from '@mui/icons-material/Publish';
import ArchiveIcon from '@mui/icons-material/Archive';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import BarChartIcon from '@mui/icons-material/BarChart';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import ClassIcon from '@mui/icons-material/Class';
import GroupsIcon from '@mui/icons-material/Groups';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import AssessmentIcon from '@mui/icons-material/Assessment';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import EventNoteIcon from '@mui/icons-material/EventNote';
import LockIcon from '@mui/icons-material/Lock';
import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import ViewListIcon from '@mui/icons-material/ViewList';
import FunctionsIcon from '@mui/icons-material/Functions';
import ShieldIcon from '@mui/icons-material/Shield';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import LabelIcon from '@mui/icons-material/Label';
import WidgetsIcon from '@mui/icons-material/Widgets';
import ConstructionIcon from '@mui/icons-material/Construction';
import HubIcon from '@mui/icons-material/Hub';

const ICON_MAP: Record<string, SvgIconComponent> = {
  dashboard: DashboardIcon,
  people: PeopleIcon,
  security: SecurityIcon,
  admin: AdminPanelSettingsIcon,
  admin_panel_settings: AdminPanelSettingsIcon,
  shield: ShieldIcon,
  lock: LockIcon,
  assignment_ind: AssignmentIndIcon,
  settings: SettingsIcon,
  school: SchoolIcon,
  ballot: BallotIcon,
  book: MenuBookIcon,
  category: CategoryIcon,
  account_tree: AccountTreeIcon,
  hub: HubIcon,
  library_books: LibraryBooksIcon,
  grading: GradingIcon,
  star: StarIcon,
  location_city: LocationCityIcon,
  signpost: SignpostIcon,
  analytics: AnalyticsIcon,
  search: ManageSearchIcon,
  monitor_heart: MonitorHeartIcon,
  quiz: QuizIcon,
  topic: TopicIcon,
  layers: LayersIcon,
  auto_stories: AutoStoriesIcon,
  fitness_center: FitnessCenterIcon,
  science: ScienceIcon,
  library_music: LibraryMusicIcon,
  person: PersonIcon,
  image: ImageIcon,
  videocam: VideocamIcon,
  graphic_eq: GraphicEqIcon,
  edit: EditIcon,
  rate_review: RateReviewIcon,
  publish: PublishIcon,
  archive: ArchiveIcon,
  format_list_bulleted: FormatListBulletedIcon,
  bar_chart: BarChartIcon,
  lightbulb: LightbulbIcon,
  fact_check: FactCheckIcon,
  class_icon: ClassIcon,
  groups: GroupsIcon,
  emoji_events: EmojiEventsIcon,
  assessment: AssessmentIcon,
  account_tree_outlined: AccountTreeOutlinedIcon,
  event_note: EventNoteIcon,
  dictionary: ViewListIcon,
  stairs: FunctionsIcon,
  open_in_new: OpenInNewIcon,
  label: LabelIcon,
  widgets: WidgetsIcon,
  construction: ConstructionIcon,
  build: ConstructionIcon,
};

const FALLBACK_ICON: SvgIconComponent = WidgetsIcon;

export function resolveIcon(iconName?: string | null): SvgIconComponent | null {
  if (!iconName) return null;
  return ICON_MAP[iconName] ?? null;
}

export function resolveIconWithFallback(iconName?: string | null): SvgIconComponent {
  return resolveIcon(iconName) ?? FALLBACK_ICON;
}


