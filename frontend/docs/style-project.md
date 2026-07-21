# SchoolPoint Design Constitution v1.0

## Status

Approved

Version: 1.0

Owner: SchoolPoint Product Team

Purpose:

This document is the single source of truth for all visual, UX, UI, and frontend decisions inside the SchoolPoint ecosystem.

Every future screen, component, animation, theme, feature, and design proposal must comply with this document.

No visual decision should be made outside the principles described below.

When new ideas appear, this document should be updated rather than ignored.

---

# 1. Design Philosophy

SchoolPoint is not:

- an electronic journal;
- a government portal;
- a CRM;
- a school ERP system;
- a spreadsheet application.

SchoolPoint is:

"A student growth platform."

The interface must communicate:

- progress;
- growth;
- achievement;
- clarity;
- motivation.

Every screen should help users understand:

- where they are;
- what is happening;
- what to do next.

If a design decision prioritizes beauty over usability, usability wins.

If a design decision prioritizes animation over clarity, clarity wins.

If a design decision increases complexity without increasing value, complexity loses.

---

# 2. Core Design Principles

## Principle 1

Clarity over decoration.

## Principle 2

Information hierarchy over visual effects.

## Principle 3

User goals over designer preferences.

## Principle 4

Consistency over creativity.

## Principle 5

Growth-oriented experience.

The platform should feel like a place where progress is visible.

---

# 3. Design System Architecture

The SchoolPoint Design System consists of three layers.

Layer 1:

Design Tokens

Layer 2:

Themes

Layer 3:

Components

Nothing may bypass this hierarchy.

---

# 4. Design Tokens

Tokens are the foundation of the entire visual system.

All themes inherit from tokens.

All components consume tokens.

Direct hardcoded colors are prohibited.

---

# 5. Typography

Primary Font Family:

Inter

No alternative font families are allowed without approval.

---

Font Weights

400 — Body Text

500 — Labels

600 — Section Titles

700 — Headings

---

Font Sizes

H1 — 36px

H2 — 30px

H3 — 24px

H4 — 20px

Body Large — 16px

Body Small — 14px

Caption — 12px

---

Line Height

1.5 default

1.2 for headings

---

# 6. Border Radius System

Buttons — 12px

Inputs — 16px

Cards — 24px

Hero Cards — 28px

Dialogs — 24px

Chips — 999px

The radius system must remain consistent across the entire platform.

---

# 7. Spacing System

Base Unit = 8px

Allowed spacing values:

4px

8px

16px

24px

32px

40px

48px

64px

No arbitrary spacing values.

---

# 8. Elevation System

Level 0

No shadow

---

Level 1

0 2px 8px rgba(0,0,0,0.15)

---

Level 2

0 8px 24px rgba(0,0,0,0.25)

---

Level 3

0 16px 40px rgba(0,0,0,0.35)

---

# 9. Color System

Brand Color

Primary Green

#4ADE80

Meaning:

Growth

Progress

Learning

Achievement

This color represents SchoolPoint.

Not the cucumber rank.

Not gamification.

The entire platform.

---

Success

#22C55E

Warning

#F59E0B

Error

#EF4444

Info

#3B82F6

---

# 10. Role Color System

Student

#22C55E

---

Teacher

#3B82F6

---

Parent

#8B5CF6

---

Administrator

#F97316

These colors must remain consistent across all modules.

---

# 11. Gamification Color System

XP

#4ADE80

---

Level

#FBBF24

---

Achievement

#F59E0B

---

Title

#A855F7

---

Ranking

#06B6D4

---

# 12. Theme Architecture

Only Design Tokens may define colors.

Themes map tokens into visual appearance.

---

# 13. SchoolPoint Light Theme

Primary Background

#F8FAFC

---

Secondary Background

#FFFFFF

---

Elevated Surface

#F1F5F9

---

Border

#E2E8F0

---

Primary Text

#0F172A

---

Secondary Text

#475569

---

Muted Text

#64748B

---

# 14. SchoolPoint Dark Theme

Primary Background

#0D1117

---

Secondary Background

#161B22

---

Elevated Surface

#1C2128

---

Border

rgba(255,255,255,0.06)

---

Primary Text

#F8FAFC

---

Secondary Text

#94A3B8

---

Muted Text

#64748B

---

# 15. Theme Switching

Supported Themes:

SchoolPoint Light

SchoolPoint Dark

Future themes require separate approval.

---

Default Theme Strategy

Administrator → Light

Teacher → Light

Student → Dark

Parent → Dark

Users may change themes manually.

---

# 16. Animation Principles

Animations support usability.

Animations never exist for decoration alone.

---

Default Duration

200ms

250ms

300ms

Maximum:

500ms

---

Animation Library

Framer Motion

No competing animation frameworks.

---

Allowed Effects

Fade

Slide

Scale

Elevation

Opacity

---

Avoid

Spinning

Infinite motion

Aggressive bouncing

Distracting effects

---

Exceptions

Achievements

Titles

Level Up Events

Reward Animations

---

# 17. Icons

Official Icon System:

Material Symbols Rounded

No mixed icon libraries.

No outlined/random third-party icon sets.

---

# 18. Tables

Tables are secondary UI patterns.

Default representation:

Cards

Alternative representation:

Tables

Tables exist only when bulk operations are needed.

---

# 19. Mobile Strategy

Administrator

Desktop First

---

Teacher

Desktop First

Tablet Friendly

---

Student

Mobile First

---

Parent

Mobile First

---

# 20. Accessibility

WCAG AA minimum

Keyboard navigation required

Visible focus states required

Readable contrast required

Screen reader support preferred

---

# 21. Component Governance

Every new component must answer:

Why does it exist?

Can an existing component solve the problem?

Does it follow tokens?

Does it support both themes?

Does it follow spacing rules?

If not, redesign it.

---

# 22. Design Review Rule

Before any screen is approved:

Typography Review

Color Review

Spacing Review

Theme Review

Accessibility Review

Consistency Review

Only then may implementation begin.

---

# 23. Future Modifications

This document is living documentation.

New ideas are welcome.

However:

No design decision may violate this document without a formal update.

The document evolves.

The principles remain.
