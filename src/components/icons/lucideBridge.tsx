import { forwardRef, useLayoutEffect, useRef } from "react";
import * as RawLucide from "lucide-react-raw";
import type { LucideIcon, LucideProps } from "lucide-react-raw";
import { render, secondary } from "@/vendor/kubai/kit.mjs";
import { animate } from "@/vendor/kubai/motion.mjs";
import { duotoneIcons } from "./duotoneIcons.js";
import { useIconStyle, type IconStyle } from "@/lib/iconStyle";
import "./module-icons.css";

export * from "lucide-react-raw";

type DuotoneIconName = Extract<keyof typeof duotoneIcons, string>;

const PALETTES: Record<Exclude<IconStyle, "colorful" | "minimal">, string> = {
  apricot: "#C97A42",
  bluegray: "#6F87B5",
};

let nextId = 0;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function resolveColors(accent: string, mode: IconStyle, customColor?: string) {
  if (customColor === "currentColor") return { a: customColor, b: "color-mix(in srgb, currentColor 38%, transparent)" };
  const override = customColor && HEX_COLOR.test(customColor) ? customColor : null;
  const primary = override ?? (mode === "apricot" || mode === "bluegray" ? PALETTES[mode] : accent);
  return { a: primary, b: secondary(primary) };
}

function duotoneIcon(Line: LucideIcon, name: DuotoneIconName): LucideIcon {
  const drawing = duotoneIcons[name];
  const spec = { moves: drawing.moves, ...("ms" in drawing ? { ms: drawing.ms } : {}) };

  const Wrapped = forwardRef<SVGSVGElement, LucideProps>(function KubaiDuotoneIcon(
    { className, size, style, color, strokeWidth: _sw, absoluteStrokeWidth: _asw, ...rest },
    ref,
  ) {
    const mode = useIconStyle();
    const host = useRef<HTMLSpanElement>(null);
    const colorful = mode !== "minimal";

    useLayoutEffect(() => {
      const container = host.current;
      if (!colorful || !container) return;

      const id = `kd${nextId++}`;
      const { a, b } = resolveColors(drawing.accent, mode, color);
      container.innerHTML = render(drawing, { size: 16, a, b, id, motion: true });
      const svg = container.firstElementChild as SVGSVGElement | null;
      if (!svg) return;

      const player = animate(svg, spec);
      const control = container.closest("a, button, [tabindex]") || container;
      let hovered = false;
      let focused = false;
      const update = () => player.hover(hovered || focused);
      const enter = () => { hovered = true; update(); };
      const leave = () => { hovered = false; update(); };
      const focus = () => { focused = true; update(); };
      const blur = () => { focused = false; update(); };

      control.addEventListener("pointerenter", enter);
      control.addEventListener("pointerleave", leave);
      control.addEventListener("focusin", focus);
      control.addEventListener("focusout", blur);

      return () => {
        control.removeEventListener("pointerenter", enter);
        control.removeEventListener("pointerleave", leave);
        control.removeEventListener("focusin", focus);
        control.removeEventListener("focusout", blur);
        player.hover(false);
        container.innerHTML = "";
      };
    }, [colorful, mode, color]);

    if (!colorful) {
      return <Line ref={ref} className={className} size={size} color={color} style={style} {...rest} />;
    }

    const sizeStyle = size !== undefined ? { width: size, height: size } : undefined;
    return (
      <span
        ref={host}
        aria-hidden="true"
        data-kubai-icon={name}
        className={`module-artwork ${className ?? ""}`}
        style={{ ...sizeStyle, ...style }}
      />
    );
  });

  Wrapped.displayName = `KubaiDuotone(${name})`;
  return Wrapped as LucideIcon;
}

// Navigation & core modules
export const LayoutDashboard = duotoneIcon(RawLucide.LayoutDashboard, "home");
export const Home = duotoneIcon(RawLucide.Home, "home");
export const CalendarDays = duotoneIcon(RawLucide.CalendarDays, "calendar");
export const Calendar = duotoneIcon(RawLucide.Calendar, "calendar");
export const CalendarClock = duotoneIcon(RawLucide.CalendarClock, "calendar");
export const CalendarCheck = duotoneIcon(RawLucide.CalendarCheck, "calendar-check");
export const CalendarPlus = duotoneIcon(RawLucide.CalendarPlus, "calendar-plus");
export const CalendarMinus = duotoneIcon(RawLucide.CalendarMinus, "calendar-minus");
export const CheckSquare = duotoneIcon(RawLucide.CheckSquare, "clipboard-check");
export const ClipboardList = duotoneIcon(RawLucide.ClipboardList, "clipboard");
export const ListPlus = duotoneIcon(RawLucide.ListPlus, "clipboard-plus");
export const ListTree = duotoneIcon(RawLucide.ListTree, "list");
export const Wallet = duotoneIcon(RawLucide.Wallet, "wallet");
export const Package = duotoneIcon(RawLucide.Package, "package");
export const Newspaper = duotoneIcon(RawLucide.Newspaper, "newspaper");
export const ReceiptText = duotoneIcon(RawLucide.ReceiptText, "receipt");
export const Kanban = duotoneIcon(RawLucide.Kanban, "kanban");
export const Target = duotoneIcon(RawLucide.Target, "target");
export const Lightbulb = duotoneIcon(RawLucide.Lightbulb, "lightbulb");
export const BookOpen = duotoneIcon(RawLucide.BookOpen, "book-open");
export const BookMarked = duotoneIcon(RawLucide.BookMarked, "bookmark");
export const Sparkles = duotoneIcon(RawLucide.Sparkles, "sparkles");
export const Stars = duotoneIcon(RawLucide.Stars, "sparkles");
export const Settings = duotoneIcon(RawLucide.Settings, "settings");
export const Settings2 = duotoneIcon(RawLucide.Settings2, "sliders");
export const Sliders = duotoneIcon(RawLucide.Sliders, "sliders");
export const ShoppingBag = duotoneIcon(RawLucide.ShoppingBag, "shopping-bag");
export const LogOut = duotoneIcon(RawLucide.LogOut, "log-out");
export const Clock = duotoneIcon(RawLucide.Clock, "clock");
export const Clock3 = duotoneIcon(RawLucide.Clock3, "clock");
export const Timer = duotoneIcon(RawLucide.Timer, "alarm-clock");
export const Flame = duotoneIcon(RawLucide.Flame, "flame");
export const Carrot = duotoneIcon(RawLucide.Carrot, "fridge");
export const Scale = duotoneIcon(RawLucide.Scale, "scale");
export const TrendingDown = duotoneIcon(RawLucide.TrendingDown, "trending-down");
export const TrendingUp = duotoneIcon(RawLucide.TrendingUp, "trending-up");
export const Languages = duotoneIcon(RawLucide.Languages, "globe");
export const Globe = duotoneIcon(RawLucide.Globe, "globe");

// Actions, editing, files, media
export const Pencil = duotoneIcon(RawLucide.Pencil, "pencil");
export const Edit2 = duotoneIcon(RawLucide.Edit2, "pencil");
export const PencilLine = duotoneIcon(RawLucide.PencilLine, "pencil");
export const PenLine = duotoneIcon(RawLucide.PenLine, "pencil");
export const Feather = duotoneIcon(RawLucide.Feather, "pencil");
export const Trash2 = duotoneIcon(RawLucide.Trash2, "trash");
export const Search = duotoneIcon(RawLucide.Search, "search");
export const Copy = duotoneIcon(RawLucide.Copy, "copy");
export const Save = duotoneIcon(RawLucide.Save, "save");
export const Download = duotoneIcon(RawLucide.Download, "download");
export const Upload = duotoneIcon(RawLucide.Upload, "upload");
export const RefreshCw = duotoneIcon(RawLucide.RefreshCw, "sync");
export const RotateCcw = duotoneIcon(RawLucide.RotateCcw, "rotate-ccw");
export const Undo2 = duotoneIcon(RawLucide.Undo2, "undo");
export const Repeat = duotoneIcon(RawLucide.Repeat, "repeat");
export const History = duotoneIcon(RawLucide.History, "history");
export const Eye = duotoneIcon(RawLucide.Eye, "eye");
export const Focus = duotoneIcon(RawLucide.Focus, "focus");
export const Send = duotoneIcon(RawLucide.Send, "send");
export const Camera = duotoneIcon(RawLucide.Camera, "camera");
export const Image = duotoneIcon(RawLucide.Image, "image");
export const ImageIcon = duotoneIcon(RawLucide.ImageIcon, "image");
export const ImagePlus = duotoneIcon(RawLucide.ImagePlus, "image-sparkle");
export const FileText = duotoneIcon(RawLucide.FileText, "file-text");
export const ScrollText = duotoneIcon(RawLucide.ScrollText, "notebook");
export const Folder = duotoneIcon(RawLucide.Folder, "folder");
export const FolderOpen = duotoneIcon(RawLucide.FolderOpen, "folder-open");
export const Archive = duotoneIcon(RawLucide.Archive, "archive");
export const ArchiveRestore = duotoneIcon(RawLucide.ArchiveRestore, "archive");
export const ExternalLink = duotoneIcon(RawLucide.ExternalLink, "external-link");
export const Link2 = duotoneIcon(RawLucide.Link2, "link");
export const AlignLeft = duotoneIcon(RawLucide.AlignLeft, "align-left");
export const Maximize2 = duotoneIcon(RawLucide.Maximize2, "maximize");
export const Minimize2 = duotoneIcon(RawLucide.Minimize2, "minimize");
export const PanelLeft = duotoneIcon(RawLucide.PanelLeft, "sidebar");
export const MoreHorizontal = duotoneIcon(RawLucide.MoreHorizontal, "more-horizontal");
export const ArrowRightLeft = duotoneIcon(RawLucide.ArrowRightLeft, "arrow-left-right");
export const Play = duotoneIcon(RawLucide.Play, "play");
export const Pause = duotoneIcon(RawLucide.Pause, "pause");

// Status, security, AI, communication
export const Bot = duotoneIcon(RawLucide.Bot, "bot");
export const Wand2 = duotoneIcon(RawLucide.Wand2, "wand");
export const Brain = duotoneIcon(RawLucide.Brain, "sparkles");
export const CheckCircle2 = duotoneIcon(RawLucide.CheckCircle2, "circle-check");
export const CircleCheck = duotoneIcon(RawLucide.CircleCheck, "circle-check");
export const CircleDot = duotoneIcon(RawLucide.CircleDot, "circle-dot");
export const AlertCircle = duotoneIcon(RawLucide.AlertCircle, "circle-alert");
export const CircleAlert = duotoneIcon(RawLucide.CircleAlert, "circle-alert");
export const AlertTriangle = duotoneIcon(RawLucide.AlertTriangle, "triangle-alert");
export const Info = duotoneIcon(RawLucide.Info, "info");
export const KeyRound = duotoneIcon(RawLucide.KeyRound, "key");
export const Lock = duotoneIcon(RawLucide.Lock, "lock");
export const Shield = duotoneIcon(RawLucide.Shield, "shield");
export const ShieldCheck = duotoneIcon(RawLucide.ShieldCheck, "badge-verified");
export const MessageSquare = duotoneIcon(RawLucide.MessageSquare, "message-square");
export const Quote = duotoneIcon(RawLucide.Quote, "quote");
export const Tag = duotoneIcon(RawLucide.Tag, "tag");
export const Ticket = duotoneIcon(RawLucide.Ticket, "ticket");

// Life, fortune, hobbies, categories
export const Sun = duotoneIcon(RawLucide.Sun, "sun");
export const Moon = duotoneIcon(RawLucide.Moon, "moon");
export const Star = duotoneIcon(RawLucide.Star, "star");
export const Cloud = duotoneIcon(RawLucide.Cloud, "cloud");
export const Zap = duotoneIcon(RawLucide.Zap, "cloud-lightning");
export const Snowflake = duotoneIcon(RawLucide.Snowflake, "cloud-snow");
export const Compass = duotoneIcon(RawLucide.Compass, "compass");
export const Flag = duotoneIcon(RawLucide.Flag, "flag");
export const Trophy = duotoneIcon(RawLucide.Trophy, "trophy");
export const Crown = duotoneIcon(RawLucide.Crown, "crown");
export const Gem = duotoneIcon(RawLucide.Gem, "gem");
export const Gift = duotoneIcon(RawLucide.Gift, "gift");
export const Heart = duotoneIcon(RawLucide.Heart, "heart");
export const HeartPulse = duotoneIcon(RawLucide.HeartPulse, "heart-pulse");
export const Coffee = duotoneIcon(RawLucide.Coffee, "coffee");
export const Cookie = duotoneIcon(RawLucide.Cookie, "cookie");
export const UtensilsCrossed = duotoneIcon(RawLucide.UtensilsCrossed, "utensils");
export const Dumbbell = duotoneIcon(RawLucide.Dumbbell, "dumbbell");
export const Gamepad2 = duotoneIcon(RawLucide.Gamepad2, "gamepad");
export const GraduationCap = duotoneIcon(RawLucide.GraduationCap, "graduation-cap");
export const FlaskConical = duotoneIcon(RawLucide.FlaskConical, "flask");
export const Monitor = duotoneIcon(RawLucide.Monitor, "monitor");
export const Smartphone = duotoneIcon(RawLucide.Smartphone, "smartphone");
export const Shirt = duotoneIcon(RawLucide.Shirt, "hanger");
export const BedDouble = duotoneIcon(RawLucide.BedDouble, "bed");
export const Bus = duotoneIcon(RawLucide.Bus, "bus");
export const Leaf = duotoneIcon(RawLucide.Leaf, "leaf");
export const Mountain = duotoneIcon(RawLucide.Mountain, "mountain");
export const Anchor = duotoneIcon(RawLucide.Anchor, "anchor");
export const Music = duotoneIcon(RawLucide.Music, "music");
export const Cat = duotoneIcon(RawLucide.Cat, "paw");
export const Hexagon = duotoneIcon(RawLucide.Hexagon, "shapes");
