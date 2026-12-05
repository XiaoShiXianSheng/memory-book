# 时光有迹 · Responsive H5/PWA + Alipay Mini Program Design Brief

## Product intent
A private, emotionally resonant memory-book maker for couples, families and friends. Users paste chat history and select photos; the browser locally creates an editable, printable and shareable book. The same product experience must work as responsive H5 and installable PWA. Alipay Mini Program is a first distribution target, implemented as a platform-native adapter rather than a webview wrapper.

## Design philosophy
**Archival editorial × literary photography × Apple-grade interaction restraint.**
The product should feel like a carefully art-directed independent photobook, not a SaaS dashboard or generic AI landing page. The hero's distinctive object is a tangible book cover with a photographic memory collage. The rest of the interface stays quiet and legible.

## Design tokens
- Paper: #F3EEE5; surface: #FBF8F2; deep paper: #E9E0D3
- Ink: #252720; secondary ink: #66675D; muted: #8D8B80
- Accent: #9A6548; deep accent: #714630; olive: #65715C; champagne: #B89A6B
- Panel radius: 16px; control radius: 9px
- Spacing: 4 / 8 / 12 / 16 / 24 / 32 / 48
- Type: locally hosted Noto Serif SC for emotional display / book typography; system sans for controls and utility copy
- Motion: action-led, 240–320ms cubic-bezier(.2,.8,.2,1), <=8px travel; reduced-motion respected

## Responsive composition
- Desktop: wide editorial hero, copy left / book artifact right; max content width 1160px.
- Mobile: single-column, title and CTA first, book artifact below; 375px baseline, safe-area aware.
- Tablet: preserve hierarchy and book illustration while reducing negative space.
- Input/result flows remain readable single-column reading surfaces, never squeezed desktop cards.

## Interaction principles
- Keep the existing local-only privacy promise visible before the first CTA.
- The primary action says exactly what it does.
- The book preview is decorative and has no false interaction.
- Existing create/demo/theme/edit/export interactions must remain intact.
- No third-party requests, analytics, trackers or remote fonts.

## Alipay adaptation constraints
- Keep core parsing, story generation, layout data and design tokens platform-agnostic.
- Create a separate Alipay mini-program presentation layer using native AXML/ACSS/JS and supported APIs.
- Replace browser-only file/share/print/PWA APIs with Alipay-native file selection, temporary file, save/share and export flows; HEIC/MOV behavior requires device verification.
- Never claim an Alipay build is release-ready until compiled and tested in Alipay Developer Tools on real devices.

## Quality gates
- Existing 9 functional checks in docs/GPT-BRIEF.md remain mandatory.
- Visual review at 375x812, 768x1024 and 1280x800 with actual screenshots.
- No horizontal overflow; tap targets >=44px; keyboard focus and reduced motion.
- MoneyOS UI Beauty Gate: score each of 6 dimensions 0–2; <9/12 triggers redesign; >=9 requires recording any deductions.
