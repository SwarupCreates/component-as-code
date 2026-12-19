# Native effects inspector

DES-EFX-01 drop shadows received user-reported manual acceptance 10/10. See [document and rendering semantics](vector-architecture.md#layer-and-group-effects) and [generated applications](engines.md#layer-effects-export).

UX-INSPECTOR-01 uses one parent scrollport. The Effects heading and per-slot disclosure buttons remain independent from Add, visibility and Remove. Stable slot IDs key animated rows. Place future effect-specific controls inside the same disclosure and key any replacement body by type. Changing type must preserve slot identity, history and focus. Never give the inline stack a second scrollbar. Keep true floating panels anchored and independently bounded.

Only Drop shadow exists at this checkpoint. Verify switching when DES-EFX-02A supplies another type. DES-EFX-02B covers progressive layer and background blur. Inner shadow, further non-destructive effects and advanced animated composition remain future work.
