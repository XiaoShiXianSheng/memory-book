# 时光有迹 · Responsive H5/PWA + Alipay Mini Program Design Brief

## Product intent
A private, emotionally resonant memory-book maker for couples, families and friends. Users paste chat history and select photos; the browser locally creates an editable, printable and shareable book. The same product experience must work as responsive H5 and installable PWA. Alipay Mini Program is a first distribution target, implemented as a platform-native adapter rather than a webview wrapper.

## Design philosophy
**Archival editorial × literary photography × Apple-grade interaction restraint.** It should feel like a carefully art-directed independent photobook, not a SaaS dashboard or generic AI landing page. The book cover is the distinctive hero object; utility screens remain quiet and legible.

## Design tokens
Paper #F3EEE5; surface #FBF8F2; deep paper #E9E0D3; ink #252720; secondary #66675D; accent #9A6548; olive #65715C; champagne #B89A6B. Panel radius 16px; control radius 9px; spacing 4/8/12/16/24/32/48. Serif display typography; system sans for controls. Motion 240–320ms and reduced-motion respected.

## Responsive composition
- Desktop: max width 1160px, editorial hero with copy left and book artifact right.
- Mobile: single column, title and CTA first, book below; 375px baseline and safe-area aware.
- Tablet: preserve hierarchy and book illustration.
- H5 static entry and QMuse React build both receive the same homepage and design tokens.

## Interaction and privacy
Keep the local-only privacy promise visible before the primary CTA. Existing create/demo/theme/edit/export handlers and IDs remain unchanged. No third-party requests, trackers or remote fonts are added.

## Alipay adaptation
Share platform-agnostic parsing, statistics, timeline and story data models. Build a native Alipay presentation layer with AXML/ACSS/JS and supported APIs; replace browser-only file/share/print/PWA APIs. Verify HEIC/MOV behavior on real devices; do not ship unsupported formats silently.

## Quality gates
Run the existing 9 functional checks from docs/GPT-BRIEF.md. Capture real screenshots at 375x812, 768x1024 and 1280x800; check overflow, tap targets >=44px, focus, reduced motion, privacy and export. MoneyOS Beauty Gate: 6 dimensions scored 0–2; <9/12 requires redesign.
