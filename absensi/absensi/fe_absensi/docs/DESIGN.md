---
name: EduPresensi Modern Clean
colors:
  surface: '#f8f9ff'
  surface-dim: '#d0dbed'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e6eeff'
  surface-container-high: '#dee9fc'
  surface-container-highest: '#d9e3f6'
  on-surface: '#121c2a'
  on-surface-variant: '#3d4a3d'
  inverse-surface: '#27313f'
  inverse-on-surface: '#eaf1ff'
  outline: '#6d7b6c'
  outline-variant: '#bccbb9'
  surface-tint: '#006e2f'
  primary: '#006e2f'
  on-primary: '#ffffff'
  primary-container: '#22c55e'
  on-primary-container: '#004b1e'
  inverse-primary: '#4ae176'
  secondary: '#9d4300'
  on-secondary: '#ffffff'
  secondary-container: '#fd761a'
  on-secondary-container: '#5c2400'
  tertiary: '#9e4036'
  on-tertiary: '#ffffff'
  tertiary-container: '#ff8b7c'
  on-tertiary-container: '#76231b'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#6bff8f'
  primary-fixed-dim: '#4ae176'
  on-primary-fixed: '#002109'
  on-primary-fixed-variant: '#005321'
  secondary-fixed: '#ffdbca'
  secondary-fixed-dim: '#ffb690'
  on-secondary-fixed: '#341100'
  on-secondary-fixed-variant: '#783200'
  tertiary-fixed: '#ffdad5'
  tertiary-fixed-dim: '#ffb4a9'
  on-tertiary-fixed: '#410001'
  on-tertiary-fixed-variant: '#7f2a21'
  background: '#f8f9ff'
  on-background: '#121c2a'
  surface-variant: '#d9e3f6'
  surface-background: '#F8FAFC'
  surface-card: '#FFFFFF'
  border-subtle: '#E2E8F0'
  text-muted: '#64748B'
  status-hadir: '#22C55E'
  status-terlambat: '#F97316'
  status-izin: '#3B82F6'
  status-sakit: '#8B5CF6'
  status-alpa: '#EF4444'
  status-hadir-surface: '#F0FDF4'
  status-terlambat-surface: '#FFF7ED'
  status-izin-surface: '#EFF6FF'
  status-sakit-surface: '#F5F3FF'
  status-alpa-surface: '#FEF2F2'
typography:
  display:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 30px
    fontWeight: '700'
    lineHeight: 38px
    letterSpacing: -0.015em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-md-medium:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: '600'
    lineHeight: 18px
  caption:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  caption-bold:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-mobile: 1rem
  margin: 2rem
  margin-mobile: 1rem
  space-xxs: 0.25rem
  space-xs: 0.5rem
  space-sm: 0.75rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
  space-2xl: 3rem
---

## Brand & Style

The design system establishes a clean, modern, friendly, and professional environment tailored for educational attendance and student monitoring. It caters to a varied spectrum of users: active students logging daily check-ins on mobile devices, teachers and homeroom advisors managing classroom metrics, administrative personnel orchestrating core records, and school principals reviewing institutional intelligence.

The visual style blends modern corporate clarity with warm, welcoming accessibility. Whitespace serves as a functional structure rather than just aesthetic padding, ensuring high readability and rapid data intake. The UI avoids rigid authoritarian severity, opting instead for a bright, approachable palette with rounded surfaces, soft visual anchors, and unambiguous semantic color feedback. Interactions are intuitive and confidence-inspiring, minimizing friction during rapid morning attendance rushes and providing reassuring feedback on every submitted request.

## Colors

The palette balances clean utilitarian whites and slates with high-clarity status signifiers.

- **Primary (`#22C55E`)**: Represents growth, validation, and confirmed attendance. Used for key affirmative actions, primary buttons, confirmed check-ins, and active navigation indicators.
- **Secondary / Accent (`#F97316`)**: Represents urgency, intermediate attention, and pending states. Used for secondary notifications, call-to-action highlights, and late arrival warnings.
- **Neutral (`#1F2937` & `#64748B`)**: Charcoal dark tone provides high contrast readability for headlines and primary body text without the harshness of pure black, while slate gray handles secondary context and captions.
- **Surfaces (`#FFFFFF` & `#F8FAFC`)**: A crisp off-white canvas provides seamless separation against elevated pure-white card containers.

### Attendance & Monitoring Semantic Statuses
Status colors must pair standard stroke/text tones with dedicated tinted surfaces (`surface-*`) at 8–12% opacity to maintain WCAG AA readability:
- **Hadir (Present)**: `#22C55E` text/icon on `#F0FDF4` background.
- **Terlambat / Menunggu (Late / Pending)**: `#F97316` text/icon on `#FFF7ED` background.
- **Izin (Excused Leave)**: `#3B82F6` text/icon on `#EFF6FF` background.
- **Sakit (Sick Leave)**: `#8B5CF6` text/icon on `#F5F3FF` background.
- **Alpa / Danger (Absent / Unauthorized)**: `#EF4444` text/icon on `#FEF2F2` background.

## Typography

The typography leverages **Plus Jakarta Sans** across all hierarchies to combine friendly geometric curves with professional typographic balance. 

- **Display & Large Headlines**: Set with tight letter spacing and a bold weight for dashboard greetings, student profile titles, and major card aggregates.
- **Headings (MD/SM)**: Structure module tables, section dividers, and modal dialogs with confident distinction.
- **Body & Data**: Engineered around a 14px default standard (`body-md`) with 20px line heights for dense yet readable attendance spreadsheets, logs, and administrative tables.
- **Labels & Badges**: Employs semi-bold and bold weights with subtle letter-spacing adjustments to ensure status pills and column sort headers are discernible at a glance.

## Layout & Spacing

The layout is anchored on an 8pt spatial grid scale ensuring rhythm and predictability across desktop, tablet, and mobile displays.

### Layout Model
- **Desktop (≥ 1024px)**: Fixed left vertical navigation sidebar (256px wide), top horizontal utility bar (64px high), and a fluid multi-column work area containing an auto-responsive CSS grid. Section margins are fixed at `2rem` (`32px`) with `1.5rem` (`24px`) gutters.
- **Tablet (768px – 1023px)**: Collapsed icon-rail or off-canvas drawer sidebar. Work area adjusts to a 2-column card layout with section margins scaling down to `1.5rem`.
- **Mobile (< 768px)**: Single-column linear flow. Header converts to a compact top bar with a hamburger drawer trigger and direct access to notifications. Margins drop to `1rem` (`16px`) with `1rem` gutters between modules.

### Component Spacing Discipline
- Compact controls (badge padding, table cells, form item gaps) utilize `space-xxs` (4px) to `space-sm` (12px).
- Module card interior padding follows `space-md` (16px) on mobile and `space-lg` (24px) on desktop.
- Structural section divisions utilize `space-xl` (32px) and `space-2xl` (48px).

## Elevation & Depth

Visual hierarchy uses a refined blend of subtle surface containment, low-contrast outlines, and diffuse ambient shadows to maintain a clean aesthetic that avoids visual fatigue over extended administrative use.

- **Canvas & Surface Layering**: The primary background canvas rests at `#F8FAFC`. Active cards, panels, and sidebars sit above the canvas in crisp `#FFFFFF`.
- **Ghost Outlines**: Every card, table container, and form input is bordered by a crisp `1px solid #E2E8F0` border.
- **Ambient Shadow System**:
  - *Level 0 (Flat/Inputs)*: No shadow; relies entirely on the `#E2E8F0` border.
  - *Level 1 (Cards, Tables, Panels)*: `box-shadow: 0 1px 3px 0 rgba(15, 23, 42, 0.04), 0 1px 2px -1px rgba(15, 23, 42, 0.02)`.
  - *Level 2 (Hovered Cards, Dropdowns, Popovers)*: `box-shadow: 0 4px 6px -1px rgba(15, 23, 42, 0.06), 0 2px 4px -2px rgba(15, 23, 42, 0.04)`.
  - *Level 3 (Modals, Confirmation Dialogs, Floating Drawers)*: `box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.1), 0 8px 10px -6px rgba(15, 23, 42, 0.05)`.
- **Backdrop Overlays**: Modals and mobile drawers employ a semi-transparent slate wash (`rgba(15, 23, 42, 0.4)`) coupled with a gentle `backdrop-blur(4px)`.

## Shapes

The design system uses a rounded shape language (`roundedness: 2`), softening interfaces to create an approachable, student-friendly tone while maintaining structural alignment.

- **Buttons, Form Inputs, & Dropdowns**: 8px (`0.5rem`, `rounded-md`).
- **Cards, Table Containers, & Metric Tiles**: 12px–16px (`0.75rem` to `1rem`, `rounded-lg` / `rounded-xl`).
- **Modal Dialogs & Floating Panels**: 16px (`1rem`, `rounded-xl`).
- **Status Badges, Avatars, & Pill Filters**: Fully rounded pill shapes (`9999px`, `rounded-full`).

## Components

### Buttons
- **Primary**: Solid `#22C55E` background, `#FFFFFF` text, 8px border-radius, vertical padding 10px, horizontal padding 18px. Hover state brightens/deepens to `#16A34A`. Focus visible with a 2px offset ring of `rgba(34, 197, 94, 0.4)`.
- **Secondary / Accent**: Solid `#F97316` background, `#FFFFFF` text. Used exclusively for primary review triggers (e.g., "Koreksi Kehadiran", "Proses Pengajuan").
- **Outline / Neutral**: `#FFFFFF` background with `1px solid #E2E8F0` and text `#1F2937`. Hover changes background to `#F8FAFC`.
- **Ghost**: Transparent background, `#64748B` text, turning to `#1F2937` with `#F1F5F9` background on hover.

### Status Badges
Badges are pill-shaped (`rounded-full`), padded 4px vertically and 12px horizontally, featuring an embedded 6px solid dot indicator alongside bold caption text (`12px`):
- **Hadir**: Light green background (`#F0FDF4`), `#15803D` text, `#22C55E` dot.
- **Terlambat**: Light orange background (`#FFF7ED`), `#C2410C` text, `#F97316` dot.
- **Izin**: Light blue background (`#EFF6FF`), `#1D4ED8` text, `#3B82F6` dot.
- **Sakit**: Light purple background (`#F5F3FF`), `#6D28D9` text, `#8B5CF6` dot.
- **Alpa**: Light red background (`#FEF2F2`), `#B91C1C` text, `#EF4444` dot.

### Form Inputs & Select Controls
- Top-aligned labels using `label-md` in `#1F2937` with an asterisk (`#EF4444`) for required fields.
- 42px height inputs with `1px solid #E2E8F0`, `#FFFFFF` surface, 8px radius, and placeholder text in `#94A3B8`.
- Focus ring: `border-color: #22C55E; box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.15)`.
- Error state: `border-color: #EF4444; box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.15)`, accompanied by inline error copy underneath.

### Data Tables
- Wrapped in a white bordered card container (`1px solid #E2E8F0`) with overflow-x scrolling.
- **Header (`<thead>`)**: Background `#F8FAFC`, uppercase `12px` font weight `600`, text `#64748B`, vertical padding 12px, horizontal padding 16px.
- **Rows (`<tr>`)**: Alternating hover highlights (`#F8FAFC`), bottom border `1px solid #F1F5F9`, text size 14px in `#1F2937`.
- Action column pinned or right-aligned with interactive icon buttons.

### Metric / Stat Cards
- Pure white container, 16px radius, Level 1 shadow, padding 20px.
- Top section: Stat label (`caption` in `#64748B`) paired with a colored icon enclosed in a matching 40px rounded tinted squircle.
- Center section: Numerical count rendered in `headline-lg` (`30px`) bold `#1F2937`.
- Bottom section: Contextual delta badge showing trends or completion percentages.

### Modals & Dialogs
- Centered on screen with max-width ranging from 480px (confirmation dialogs) to 720px (multi-input attendance corrections).
- Header includes title, close icon button, and subtle bottom dividing line.
- Footer aligns actions to the right: "Batal" (Ghost or Outline) on the left of "Simpan / Konfirmasi" (Primary solid).