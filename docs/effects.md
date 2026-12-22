# Native effects inspector

## GEO-01 - Rounded silhouettes

The native paint pass uses rounded paths for fills, stroke masks and trim contours before layer filters. Background blur on supported native shapes initializes from the same geometry and watches the animated foreground path to keep its mask synchronized. Existing backdrop scope and unsupported surfaces are unchanged. The inspector vertex marker is a sibling of the artwork tree.

## Stroke composition

Compose the aligned paint before the layer and ancestor effects. Outer ink extends beyond authored dimensions. Budget for miter joins when measuring filter overflow. Background blur continues using the existing backdrop silhouette. The stroke mask never contains selection chrome or shadow pixels.

DES-EFX-01 drop shadows received user-reported manual acceptance 10/10. See [document and rendering semantics](vector-architecture.md#layer-and-group-effects) and [generated applications](engines.md#layer-effects-export).

UX-INSPECTOR-01 uses one parent scrollport. The Effects heading and per-slot disclosure buttons remain independent from Add, visibility and Remove. Stable slot IDs key animated rows. Place future effect-specific controls inside the same disclosure and key any replacement body by type. Changing type must preserve slot identity, history and focus. Never give the inline stack a second scrollbar. Keep true floating panels anchored and independently bounded.

## DES-EFX-02A · Ordered stack

Add opens a portal listbox of the four registered types. Dismissal leaves history and disclosure state unchanged. Choosing a type appends a fresh slot on each selected owner and expands the section and new accordion. Toggle the name to expand any number of rows independently. Change type through the icon, retaining identity and inactive settings. Visibility leaves disclosure state intact. Shadow position, spread, blur, color, HEX, copy, eyedropper and opacity belong in that same row.

Drag the grip with a primary pointer or use Up/Down on it. Pointer capture, edge scrolling and spring displacement preview the destination without mutating the list. Escape, lost capture or cancellation abandons the gesture. Drop commits once. Multi-edit aligns from the appended end. Partial slots affect owners only. Reorder only the common suffix.

- Drop shadows use independent source masks. Consecutive drops retain the original merge order.
- Inner shadow inverts the blurred, offset mask and clips color to source alpha. Positive spread erodes the source before inversion. Text follows glyphs and groups use rendered descendants.
- Layer blur filters the accumulated foreground at its stack position. The blur control spans 0–128 px. SVG standard deviation is half the displayed value.
- Background blur combines radii by variance in one plane behind the foreground. Its placement in the list does not change the foreground order. Use a closed, filled native shape and translucent paint. Open strokes, text, imported SVG, custom paths and group containers have no backdrop mask and receive no rectangular substitute. A child can sample earlier artwork inside a group. Sampling stops at the sibling list boundary. The mask follows layer transform and opacity. Geometry changes switch to the destination clip. Extreme sizes and nested filter surfaces remain subject to browser limits.

## Uniform backdrop correction · DES-EFX-02A-R1

Nightly.2 put a CSS backdrop overlay above still-visible sharp source pixels. At translucent edges this produced bloom. Windows WebKit reported CSS support but showed a sharp seam in all six Starters. The shared renderer now wraps only earlier siblings, filters their composite once and uses an SVG path mask in source coordinates. Add premultiplied blurred coverage inside to original coverage outside. This replaces the original samples without double painting. Fill alpha tints that result independently. Stroke, later artwork, selection, grid and host are outside the input.

Reference a group containing the transformed path because WebKit ignored the referenced element's own transform. Allow a layout frame before connecting the filter to avoid Chromium caching an untransformed mask. This can briefly show a sharp source on activation. No screenshot readback or whole-editor bitmap. See [shape pixels](../scripts/check-backdrop.mjs) and [Starter runtime](../scripts/check-advanced-effects.mjs). Device Safari remains unverified. Progressive blur belongs to DES-EFX-02B.
