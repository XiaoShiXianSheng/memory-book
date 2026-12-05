# 时光有迹 · H5/PWA + Alipay Mini Program Design Brief

## Product
A private memory-book maker. Users paste chat records and select photos; the browser locally creates an editable, printable and shareable book. One responsive H5 experience also installs as a PWA. Alipay is a native platform adapter, not a webview wrapper.

## Art direction
**Premium utilitarian minimalism × editorial memory archive.** The visual metaphor is a carefully catalogued private archive: quiet monochrome canvas, precise typography, a real product-page preview, restrained rust accent, flat surfaces and deliberate whitespace. Avoid generic SaaS cards, sepia nostalgia clichés, decorative emoji, tilted mockups and captions under images.

## Tokens
- Canvas #F7F6F3; surface #FBFBFA; ink #262822; secondary #686A63; faint #8A8B85.
- Accent #9B5E47; accent soft #F3E8E1; line #E5E4DE; olive #6E7B70.
- Display typography: editorial Chinese serif for the main statement and book title; system-native sans for utility UI.
- Borders: 1px #E5E4DE; panel radius 10px; control radius 6px; no heavy shadows.
- Motion: 200–650ms, transform/opacity only, hero enters once, photo zoom max 1.025, reduced-motion respected.

## Responsive composition
- Desktop: 1160px editorial grid, copy left / actual product preview right.
- Mobile: single column, action before preview; 390px and 375px baseline.
- Tablet: keep the asymmetric composition until the breakpoint, then stack cleanly.
- H5 static entry and QMuse React entry share the same hero markup and visual system.

## Asset provenance
- The hero's product preview reuses the repository's own `docs/cover.jpg`; the QMuse build receives a copy at `qmuse-react/public/cover.jpg`. No remote photo, remote font, analytics or third-party request is added.

## Interaction and privacy
Keep the local-only privacy promise visible before the primary CTA. Preserve existing create/demo/theme/edit/export IDs and handlers. All imported chat/photo processing remains local in the browser.

## Alipay adaptation
Share platform-agnostic parsing, statistics, timeline and story data models. Build a native AXML/ACSS/JS presentation layer and replace browser-only file/share/print/PWA APIs with supported Alipay APIs. Verify HEIC/MOV behavior on real devices.

## Quality gates
Run existing 9 functional checks in docs/GPT-BRIEF.md. Capture actual screenshots at 1440, 1024, 768 and 390 widths; check overflow, tap targets, focus, reduced motion, privacy and export. No screenshot means visual gate is NOT VERIFIED.
