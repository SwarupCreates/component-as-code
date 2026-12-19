# Native effects inspector

DES-EFX-01 drop shadows received user-reported manual acceptance 10/10. See [document and rendering semantics](vector-architecture.md#layer-and-group-effects) and [generated applications](engines.md#layer-effects-export).

UX-INSPECTOR-01 uses one parent scrollport. The Effects heading and per-slot disclosure buttons remain independent from Add, visibility and Remove. Stable slot IDs key animated rows. Place future effect-specific controls inside the same disclosure and key any replacement body by type. Changing type must preserve slot identity, history and focus. Never give the inline stack a second scrollbar. Keep true floating panels anchored and independently bounded.

## DES-EFX-02A · Ordered stack

Add appends a new drop shadow. The icon opens settings, the selector changes type in place, and the eye and trash control visibility and removal. Expanded actions duplicate with a fresh ID or move one slot up/down. Keyboard activation uses the same controls. Multi-edit aligns from the appended end, including when the selected layers have different stack lengths. Partial slots affect owners only. Changing type keeps the original ID and inactive shadow controls. Undo/Redo restores the previous list.

- Drop shadows use independent source masks. Consecutive drops retain the original merge order.
- Inner shadow inverts the blurred, offset mask and clips color to source alpha. Positive spread erodes the source before inversion. Text follows glyphs and groups use rendered descendants.
- Layer blur filters the accumulated foreground at its stack position. The blur control spans 0–128 px. SVG standard deviation is half the displayed value.
- Background blur combines radii by variance in one plane behind the foreground. Its placement in the list does not change the foreground order. Use a closed, filled native shape and translucent paint. Open strokes, text, imported SVG, custom paths and group containers have no backdrop mask and receive no rectangular substitute. A child can sample earlier artwork inside a group. Filters and opacity create sampling boundaries. The clip switches to destination geometry on a state change. Browser limits still apply to extreme sizes and nested filters.

The artwork-only filter boundary keeps the grid, handles and host outside the sample. Chromium blurred local artwork while external stripes remained sharp. Windows Playwright WebKit reported support but rendered a sharp edge, so the inspector and compiler explicitly warn of a possible unblurred fill. No canvas reads or bitmap generation in the runtime. See [pixel and transition fixture](../scripts/check-advanced-effects.mjs). DES-EFX-02B reserves progressive blur.
