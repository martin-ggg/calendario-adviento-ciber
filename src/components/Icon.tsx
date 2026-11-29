import {
  Bot, BrainCircuit, BrickWall, Check, ChevronLeft, ChevronRight, CodeXml, Cookie, Database, FileBadge, Fish,
  Clock, Flag, FlaskConical, Flame, Gift, Globe, Hash, IdCard, Image, KeyRound, Lock, LockKeyhole, Mail, Moon,
  Package, Radar, Settings, ShieldCheck, Smartphone, Snowflake, Sparkles, Star, Sun, TableProperties,
  Ticket, Trophy, Wifi, type LucideIcon, type LucideProps,
} from 'lucide-react';

/** Diente (lucide no lo trae): mismo grosor y estilo de trazo. */
function Tooth(props: LucideProps) {
  const { size = 24, strokeWidth = 2, ...rest } = props;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}>
      <path d="M7 3C4.5 3 3 5 3 7.5c0 2 1 3.5 1.5 5.5s.8 5 1.8 7c.6 1.2 2 1.2 2.4 0 .5-1.6.8-4.5 3.3-4.5s2.8 2.9 3.3 4.5c.4 1.2 1.8 1.2 2.4 0 1-2 1.3-5 1.8-7S21 9.5 21 7.5C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3z" />
    </svg>
  );
}

const ICONS = {
  // Días
  key: KeyRound, hash: Hash, salt: TableProperties, hook: Fish, phone: Smartphone, padlock: LockKeyhole,
  cert: FileBadge, cookie: Cookie, idcard: IdCard, database: Database, tag: CodeXml, token: Ticket,
  port: Radar, globe: Globe, wifi: Wifi, wall: BrickWall, robot: Bot, envelope: Mail, poison: FlaskConical,
  shield: ShieldCheck, picture: Image, chip: BrainCircuit, box: Package, trophy: Trophy, tooth: Tooth,
  // Interfaz
  star: Star, sparkles: Sparkles, flame: Flame, flag: Flag, gear: Settings, gift: Gift, snow: Snowflake,
  check: Check, clock: Clock, lock: Lock, sun: Sun, moon: Moon, back: ChevronLeft, forward: ChevronRight,
} satisfies Record<string, LucideIcon | typeof Tooth>;

export type IconName = keyof typeof ICONS;

interface Props {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  filled?: boolean;
  label?: string;
}

export function Icon({ name, size = 20, strokeWidth = 2, className, filled, label }: Props) {
  const Cmp = ICONS[name];
  return (
    <Cmp
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
