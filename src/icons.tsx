import {
  Bell,
  BookMarked,
  BookOpen,
  BookUser,
  Calculator,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  GraduationCap,
  Home,
  Images,
  Inbox,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Mail,
  Megaphone,
  MessagesSquare,
  MonitorPlay,
  Newspaper,
  Phone,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  Video,
  type LucideProps,
} from 'lucide-react';

type IconProps = LucideProps & { size?: number | string };

function iconProps({ size = 18, strokeWidth = 1.75, ...rest }: IconProps): LucideProps {
  return {
    size,
    strokeWidth,
    'aria-hidden': true,
    ...rest,
  };
}

/* ---------- Administration ---------- */

export const IconGauge = (p: IconProps) => <LayoutDashboard {...iconProps(p)} />;
export const IconAccountId = (p: IconProps) => <Users {...iconProps(p)} />;
export const IconInbox = (p: IconProps) => <Inbox {...iconProps(p)} />;
export const IconMegaphone = (p: IconProps) => <Megaphone {...iconProps(p)} />;
export const IconGallery = (p: IconProps) => <Images {...iconProps(p)} />;
export const IconContactBook = (p: IconProps) => <BookUser {...iconProps(p)} />;
export const IconTrashRestore = (p: IconProps) => <Trash2 {...iconProps(p)} />;

/* ---------- Professeur ---------- */

export const IconDashboardSquares = (p: IconProps) => <LayoutDashboard {...iconProps(p)} />;
export const IconUsers = (p: IconProps) => <GraduationCap {...iconProps(p)} />;
export const IconBookCourse = (p: IconProps) => <BookMarked {...iconProps(p)} />;
export const IconNotebook = (p: IconProps) => <ClipboardList {...iconProps(p)} />;
export const IconEvaluation = (p: IconProps) => <LockKeyhole {...iconProps(p)} />;
export const IconFileCheck = (p: IconProps) => <FileCheck2 {...iconProps(p)} />;
export const IconPlayScreen = (p: IconProps) => <MonitorPlay {...iconProps(p)} />;
export const IconBell = (p: IconProps) => <Bell {...iconProps(p)} />;

/* ---------- Élève ---------- */

export const IconSunrise = (p: IconProps) => <Home {...iconProps(p)} />;
export const IconOpenBook = (p: IconProps) => <BookOpen {...iconProps(p)} />;
export const IconPaperPlane = (p: IconProps) => <ClipboardCheck {...iconProps(p)} />;
export const IconFilm = (p: IconProps) => <Video {...iconProps(p)} />;
export const IconSpeaker = (p: IconProps) => <Bell {...iconProps(p)} />;

/* ---------- Partagés ---------- */

export const IconSliders = (p: IconProps) => <Settings {...iconProps(p)} />;
export const IconChat = (p: IconProps) => <MessagesSquare {...iconProps(p)} />;
export const IconMail = (p: IconProps) => <Mail {...iconProps(p)} />;

/* ---------- Site public & utilitaires ---------- */

export const IconHome = (p: IconProps) => <Home {...iconProps(p)} />;
export const IconShieldCheck = (p: IconProps) => <ShieldCheck {...iconProps(p)} />;
export const IconGraduation = (p: IconProps) => <GraduationCap {...iconProps(p)} />;
export const IconNewspaper = (p: IconProps) => <Newspaper {...iconProps(p)} />;
export const IconPhotoStack = (p: IconProps) => <Images {...iconProps(p)} />;
export const IconPinPhone = (p: IconProps) => <Phone {...iconProps(p)} />;
export const IconCalcSmall = (p: IconProps) => <Calculator {...iconProps(p)} />;
export const IconExit = (p: IconProps) => <LogOut {...iconProps(p)} />;
