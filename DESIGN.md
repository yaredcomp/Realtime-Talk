---
name: Realtime Lab
description: A clear line to your people
colors:
  garden-green: "light-dark(#4e8b35, #4e8b35)"
  soft-leaf: "light-dark(#bae2ac, #235408)"
  warm-paper: "light-dark(#F6F1E4, #202920)"
  surface-white: "light-dark(#ffffff, #232820)"
  surface-muted: "light-dark(#eff2ee, #1a1c17)"
  ink-primary: "light-dark(#000000, #ffffff)"
  ink-secondary: "light-dark(#424a40, #9aa098)"
  on-accent: "light-dark(#0f120e, #10120f)"
  coral-error: "light-dark(#c4493c, #c4493c)"
  clear-blue: "light-dark(#1f6d8f, #3bb9f0)"
  marigold: "light-dark(#b77a08, #b77a08)"
typography:
  display:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "clamp(2.5rem, 5vw, 4.5rem)"
    fontWeight: 600
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4286
  label:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4286
rounded:
  inner: "0.375rem"
  element: "0.625rem"
  container: "0.75rem"
  page: "1.75rem"
  full: "9999px"
spacing:
  spacing-1: "0.25rem"
  spacing-2: "0.5rem"
  spacing-3: "0.75rem"
  spacing-4: "1rem"
  spacing-5: "1.25rem"
  spacing-6: "1.5rem"
  spacing-8: "2rem"
  spacing-12: "3rem"
components:
  button-primary:
    backgroundColor: "{colors.garden-green}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.element}"
  button-end-call:
    backgroundColor: "{colors.coral-error}"
    textColor: "#ffffff"
    rounded: "{rounded.full}"
    size: "3rem"
    height: "3rem"
    width: "3rem"
  video-tile:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.container}"
---

# Design System: Realtime Lab

## Overview

**Creative North Star: "The Garden Guide Map"**

Realtime Lab pairs the familiar shell of a meeting app with a vivid, open-lobe
connection motif. Garden green and warm paper make connection state legible
without turning navigation into a map or disguising ordinary call controls.
The interface is camera-first: two equal, rectangular frames remain the center
of a video call, with each participant identified even before a camera feed
arrives.

The visual language is calm and practical rather than ornamental. Figtree,
quiet dividers, soft surface layers, and concise status copy make the app easy
to scan. Green indicates connection and action; coral marks errors and ending
a call. The palette also reserves blue and marigold for distinct information
and warning roles. Product and deployment limits stay explicit in the UI.

**Key Characteristics:**
- Warm, paper-like backgrounds with dark-mode forest surfaces.
- A single open-lobe connection motif, used for brand and connection state.
- Equal labeled camera tiles and a stable, conventional call dock.
- Familiar controls, restrained depth, and responsive contact navigation.

## Colors

The palette centers on a saturated garden green against warm ivory, with
functional coral, blue, and marigold accents. Values below are the theme's
light/dark pairs.

### Primary
- **Garden Green** (`light-dark(#4e8b35, #4e8b35)`): Primary action, navigation rail, and connected state.
- **Soft Leaf** (`light-dark(#bae2ac, #235408)`): Selected and muted green surfaces.

### Secondary
- **Clear Blue** (`light-dark(#1f6d8f, #3bb9f0)`): Informational status.
- **Marigold** (`light-dark(#b77a08, #b77a08)`): Warning state.

### Tertiary
- **Coral Error** (`light-dark(#c4493c, #c4493c)`): Destructive call action and error state.

### Neutral
- **Warm Paper** (`light-dark(#F6F1E4, #202920)`): Page background in light and dark themes.
- **Surface White** (`light-dark(#ffffff, #232820)`): Cards, headers, and call controls.
- **Muted Surface** (`light-dark(#eff2ee, #1a1c17)`): Video frames and recessed content.
- **Primary Ink** (`light-dark(#000000, #ffffff)`): Main text.
- **Secondary Moss** (`light-dark(#424a40, #9aa098)`): Supporting text and quiet status.

### Named Rules
**The State-Has-a-Color Rule.** Keep green for connection and positive action,
coral for errors and destructive actions, blue for information, and marigold
for warnings. Pair color with a written status or label.

## Typography

**Display Font:** Figtree (with system sans-serif fallbacks)  
**Body Font:** Figtree (with system sans-serif fallbacks)  
**Label/Mono Font:** Figtree for labels; system monospace only for code or measured data.

Figtree is packaged locally in `public/fonts/` under the SIL Open Font License.
The generated theme also retains an external font stylesheet import, so the
local files are present but fully offline font loading is not yet verified.

### Hierarchy
- **Display** (600, `clamp(2.5rem, 5vw, 4.5rem)`, 1.04): Sign-in story heading; scales down to `clamp(2rem, 9vw, 2.75rem)` on narrow screens.
- **Headline** (600, theme heading scale, 1.33): App and section headings.
- **Title** (600, theme title scale): Contact names and form-card headings.
- **Body** (400, `0.875rem`, 1.43): Conversation and supporting interface copy.
- **Label** (500, `0.875rem`, 1.43): Inputs, participants, and call status.

### Named Rules
**The Plain-Status Rule.** Use sentence-case labels that name the person,
action, or connection state; do not make status depend on a decorative icon.

## Layout

On desktop, the signed-in workspace uses a narrow primary rail, a private
contacts rail, and a flexible conversation/call area. The video stage is capped
at `82rem`; its two equal tiles use a `16 / 10` ratio. The call dock sits
underneath the stage and keeps status and controls together.

At `68rem`, `52rem`, `40rem`, and `26rem`, the interface progressively reduces
rail density, turns contacts into a drawer, stacks camera tiles at `16 / 9`,
and hides secondary copy before core controls. The dock respects the bottom
safe area on mobile. Space follows the Astryx spacing scale, with larger gaps
between regions and compact spacing inside controls.

## Elevation & Depth

Use the theme's layered shadows sparingly: `--shadow-med` lifts the sign-in
surface and `--shadow-high` separates the open mobile contacts drawer. Most
workspace regions use surface contrast and a full border rather than elevation.

### Shadow Vocabulary
- **Surface lift** (`var(--shadow-med)`): Sign-in card.
- **Drawer lift** (`var(--shadow-high)`): Open contacts drawer.

### Named Rules
**The One-Lift Rule.** Keep persistent workspace surfaces flat; reserve strong
elevation for a layer that actually floats above the page.

## Shapes

Video frames are rectangular and use a `16 / 10` desktop ratio, changing to
`16 / 9` on mobile. Cards use the `0.75rem` container radius; controls and
participant labels use the `0.625rem` element radius. Only round call controls,
avatars, and the connection marker. Use full borders and quiet dividers rather
than decorative one-sided rules.

## Components

### Buttons
- **Shape:** Element radius for ordinary actions; round only for compact call controls.
- **Primary:** Garden green with the theme's on-accent text; use for the primary call or submit action.
- **Hover / Focus:** Keep the component's state feedback and the visible theme focus outline.
- **Destructive:** Coral end-call control, clearly labeled for assistive technology.

### Cards / Containers
- **Corner Style:** Container radius (`0.75rem`).
- **Background:** Surface color over the warm body background.
- **Shadow Strategy:** Medium lift only for the sign-in card; flat surfaces elsewhere.
- **Border:** Full, quiet theme border.
- **Internal Padding:** Use the spacing scale; the sign-in form grows from `1.25rem` to `2rem`.

### Inputs / Fields
- **Style:** Surface background, emphasized border, and element radius.
- **Focus:** Visible green-accent outline with an offset.
- **Error / Disabled:** Pair error color with an explanatory message; keep disabled actions visibly distinct.

### Navigation
- **Style:** Garden-green primary rail with conventional icon buttons; the adjacent contact list is a dense list, not a card grid.
- **Mobile:** Contact rail becomes a dismissible drawer; keep call controls in the fixed dock.

### Video Call Stage
Each participant gets an equal, labeled frame. Keep the remote and local names visible, use an avatar and status copy when a stream is absent, and preserve the same frame geometry when a camera is off.

## Do's and Don'ts

### Do:
- **Do** keep both camera views equal in area and label them as the remote participant and “You”.
- **Do** keep microphone, camera, and end-call actions reachable during a call.
- **Do** use the open-lobe mark for connection status and explain the state in text.
- **Do** retain responsive contact navigation and reduced-motion behavior.

### Don't:
- **Don't** turn the map motif into a navigation model or use it as decoration on every surface.
- **Don't** copy Google Meet or Zoom branding or exact screens.
- **Don't** imply reliable calls, email delivery, HTTPS deployment, or end-to-end encryption until configured and verified.
- **Do** explain that message history is persisted in PostgreSQL, can be read by administrators, and is not end-to-end encrypted.
