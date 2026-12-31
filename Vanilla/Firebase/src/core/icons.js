import { svgEl } from './dom.js';

function strokeIcon(size, viewBox, nodes, extraClass = '') {
  return svgEl(
    'svg',
    {
      width: size,
      height: size,
      viewBox: viewBox || '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.85',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      class: extraClass ? `ui-svg ${extraClass}` : 'ui-svg',
    },
    nodes,
  );
}

const p = (d) => svgEl('path', { d });
const c = (cx, cy, r) => svgEl('circle', { cx, cy, r });
const rect = (x, y, w, h, rx = 2) => svgEl('rect', { x, y, width: w, height: h, rx });
const poly = (points) => svgEl('polyline', { points });
const polygon = (points) => svgEl('polygon', { points });
const line = (x1, y1, x2, y2) => svgEl('line', { x1, y1, x2, y2 });

/* --- Icônes UI standards --- */
export const ArrowLeft = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('m12 19-7-7 7-7'), p('M19 12H5')]);
export const ArrowRight = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M5 12h14'), p('m12 5 7 7-7 7')]);
export const ArrowLeftRight = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M8 3 4 7l4 4'), p('M4 7h16'), p('m16 21 4-4-4-4'), p('M20 17H4')]);
export const ChevronLeft = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('m15 18-6-6 6-6')]);
export const ChevronRight = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('m9 18 6-6-6-6')]);
export const ChevronDown = ({ size = 16, className = '' } = {}) => strokeIcon(size, '0 0 24 24', [p('m6 9 6 6 6-6')], className);
export const Check = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M20 6 9 17l-5-5')]);
export const CheckCheck = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M18 6 7 17l-5-5'), p('m22 10-7.5 7.5L13 16')]);
export const Plus = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M5 12h14'), p('M12 5v14')]);
export const X = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M18 6 6 18'), p('m6 6 12 12')]);
export const Eye = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0'), c(12, 12, 3)]);
export const EyeOff = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49'), p('M14.084 14.158a3 3 0 0 1-4.242-4.242'), p('M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143'), line(2, 2, 22, 22)]);
export const Search = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [c(11, 11, 8), p('m21 21-4.3-4.3')]);
export const Menu = ({ size = 20 } = {}) => strokeIcon(size, '0 0 24 24', [line(4, 12, 20, 12), line(4, 6, 20, 6), line(4, 18, 20, 18)]);
export const LogOut = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4'), poly('16 17 21 12 16 7'), line(21, 12, 9, 12)]);
export const Settings = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [c(12, 12, 3), p('M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z')]);
export const Copy = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [rect(14, 14, 8, 8, 2), p('M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2')]);
export const Download = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'), poly('7 10 12 15 17 10'), line(12, 15, 12, 3)]);
export const Trash2 = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M3 6h18'), p('M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6'), p('M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'), line(10, 11, 10, 17), line(14, 11, 14, 17)]);
export const Pencil = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z')]);
export const RefreshCw = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8'), p('M21 3v5h-5'), p('M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16'), p('M8 16H3v5')]);
export const MoreHorizontal = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [c(12, 12, 1), c(19, 12, 1), c(5, 12, 1)]);
export const MoreVertical = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [c(12, 12, 1), c(12, 5, 1), c(12, 19, 1)]);
export const Send = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z'), p('m21.854 2.147-10.94 10.939')]);
export const Paperclip = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48')]);
export const FileText = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z'), p('M14 2v4a2 2 0 0 0 2 2h4'), p('M10 9H8'), p('M16 13H8'), p('M16 17H8')]);
export const FileSearch = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M14 2v4a2 2 0 0 0 2 2h4'), p('M4.268 21a2 2 0 0 0 1.727 1H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v3'), c(7, 15, 3), p('m9.5 17.5 1.5 1.5')]);
export const ExternalLink = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M15 3h6v6'), p('M10 14 21 3'), p('M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6')]);
export const Mic = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z'), p('M19 10v2a7 7 0 0 1-14 0v-2'), line(12, 19, 12, 22)]);
export const Square = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [rect(5, 5, 14, 14, 2)]);
export const Play = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [polygon('6 3 20 12 6 21 6 3')]);
export const Pause = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [rect(14, 4, 4, 16, 1), rect(6, 4, 4, 16, 1)]);
export const Video = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5'), rect(2, 6, 14, 12, 2)]);
export const Users = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'), c(9, 7, 4), p('M22 21v-2a4 4 0 0 0-3-3.87'), p('M16 3.13a4 4 0 0 1 0 7.75')]);
export const UserPlus = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'), c(9, 7, 4), line(19, 8, 19, 14), line(22, 11, 16, 11)]);
export const User = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2'), c(12, 7, 4)]);
export const UserRound = User;
export const Building2 = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z'), p('M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2'), p('M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2'), line(10, 6, 14, 6), line(10, 10, 14, 10), line(10, 14, 14, 14), line(10, 18, 14, 18)]);
export const Inbox = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [poly('22 12 16 12 14 15 10 15 8 12 2 12'), p('M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z')]);
export const Mail = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [rect(2, 4, 20, 16, 2), p('m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7')]);
export const MailPlus = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8'), p('m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'), line(19, 16, 19, 22), line(16, 19, 22, 19)]);
export const Tag = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z'), c(7.5, 7.5, 0.5)]);
export const Reply = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [poly('9 17 4 12 9 7'), p('M20 18v-2a4 4 0 0 0-4-4H4')]);
export const Phone = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z')]);
export const MapPin = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'), c(12, 10, 3)]);
export const Clock = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [c(12, 12, 10), poly('12 6 12 12 16 14')]);
export const HelpCircle = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [c(12, 12, 10), p('M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3'), line(12, 17, 12.01, 17)]);
export const Palette = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [c(13.5, 6.5, 0.5), c(17.5, 10.5, 0.5), c(8.5, 7.5, 0.5), c(6.5, 12.5, 0.5), p('M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z')]);
export const Lock = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [rect(3, 11, 18, 11, 2), p('M7 11V7a5 5 0 0 1 10 0v4')]);
export const Bell = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9'), p('M10.3 21a1.94 1.94 0 0 0 3.4 0')]);
export const SlidersHorizontal = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [line(21, 4, 14, 4), line(10, 4, 3, 4), line(21, 12, 12, 12), line(8, 12, 3, 12), line(21, 20, 16, 20), line(12, 20, 3, 20), line(14, 2, 14, 6), line(8, 10, 8, 14), line(16, 18, 16, 22)]);
export const ScanSearch = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M3 7V5a2 2 0 0 1 2-2h2'), p('M17 3h2a2 2 0 0 1 2 2v2'), p('M21 17v2a2 2 0 0 1-2 2h-2'), p('M7 21H5a2 2 0 0 1-2-2v-2'), c(12, 12, 3), p('m16 16-1.9-1.9')]);
export const ShieldAlert = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z'), line(12, 8, 12, 12), line(12, 16, 12.01, 16)]);
export const ShieldCheck = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z'), p('m9 12 2 2 4-4')]);
export const CopyCheck = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('m12 15 2 2 4-4'), rect(14, 14, 8, 8, 2), p('M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2')]);
export const Sparkles = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z')]);
export const Upload = ({ size = 16 } = {}) => strokeIcon(size, '0 0 24 24', [p('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'), poly('17 8 12 3 7 8'), line(12, 3, 12, 15)]);
export const Loader2 = ({ size = 16, className = 'spin' } = {}) => strokeIcon(size, '0 0 24 24', [p('M21 12a9 9 0 1 1-6.219-8.56')], className);
export const MessagesSquare = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [p('M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z'), p('M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1')]);

/* --- Icônes métier (/src/icons.tsx) --- */
export const IconGauge = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [rect(3, 3, 7, 9, 1), rect(14, 3, 7, 5, 1), rect(14, 12, 7, 9, 1), rect(3, 16, 7, 5, 1)]);
export const IconDashboardSquares = IconGauge;
export const IconAccountId = Users;
export const IconUsers = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [p('M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z'), p('M22 10v6'), p('M6 12.5V16a6 3 0 0 0 12 0v-3.5')]);
export const IconChat = MessagesSquare;
export const IconInbox = Inbox;
export const IconMail = Mail;
export const IconMegaphone = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [p('M4 10v4h3l9 4V6l-9 4H4z'), p('M16 9a3 3 0 0 1 0 6'), p('M8 14l1 5')]);
export const IconGallery = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [rect(3, 4, 18, 16, 2), p('M4 17l5-5 4 4 3-3 5 4'), c(8.5, 8.5, 1.3)]);
export const IconPhotoStack = IconGallery;
export const IconContactBook = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [rect(5, 3, 15, 18, 2), line(3, 7, 5, 7), line(3, 12, 5, 12), line(3, 17, 5, 17), c(12.5, 9.5, 1.8), p('M9.5 15c.6-1.4 1.7-2 3-2s2.4.6 3 2')]);
export const IconTrashRestore = Trash2;
export const IconBookCourse = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [p('M10 2v8l3-3 3 3V2'), p('M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20')]);
export const IconOpenBook = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [p('M12 6c-2-1.2-5-1.5-8-1v13c3-.5 6-.2 8 1'), p('M12 6c2-1.2 5-1.5 8-1v13c-3-.5-6-.2-8 1')]);
export const IconNotebook = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [rect(8, 2, 8, 4, 1), p('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'), line(12, 11, 16, 11), line(12, 16, 16, 16), line(8, 11, 8.01, 11), line(8, 16, 8.01, 16)]);
export const IconFileCheck = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [p('M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4'), p('M14 2v4a2 2 0 0 0 2 2h4'), p('m3 15 2 2 4-4')]);
export const IconEvaluation = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [c(12, 16, 1), rect(3, 10, 18, 12, 2), p('M7 10V7a5 5 0 0 1 10 0v3')]);
export const IconPlayScreen = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [rect(2, 3, 20, 14, 2), line(8, 21, 16, 21), line(12, 17, 12, 21), polygon('10,8 15,10 10,12')]);
export const IconBell = Bell;
export const IconSunrise = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [p('M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8'), p('M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z')]);
export const IconHome = IconSunrise;
export const IconPaperPlane = ({ size = 18 } = {}) => strokeIcon(size, '0 0 24 24', [rect(8, 2, 8, 4, 1), p('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'), p('m9 14 2 2 4-4')]);
export const IconFilm = Video;
export const IconSpeaker = Bell;
export const IconSliders = Settings;
export const IconPinPhone = Phone;
export const IconExit = LogOut;
export const IconAssignment = IconNotebook;
export const IconSubmission = IconFileCheck;
export const IconVideo = Video;
export const IconCheckBadge = IconPaperPlane;
export const IconClipboardCheck = IconPaperPlane;
