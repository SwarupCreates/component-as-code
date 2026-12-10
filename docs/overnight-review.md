# CAC overnight manual acceptance

7R.3B passed the user's 26 checks. The user also confirmed the physical iPad rotation is no longer reproducible. The original rotation cause remains unconfirmed. New milestones below remain pending manual acceptance even when automated checks pass.

## 7R.4-0 deployment updates

- [ ] **PENDING** Open the app before publishing an update. Return to the tab after the new manifest is available and check that the notice appears without reloading.
- [ ] **PENDING** Choose Later, continue editing and confirm that the same update stays dismissed for the tab session.
- [ ] **PENDING** On a fresh tab with an update available, choose Save and reload. Confirm the current route, project, preferences and imported fonts survive.
- [ ] **PENDING** In an isolated browser profile with a blocked workspace write, confirm reload stays blocked and the current edits remain available.

## 7R.4A typography metrics

- [ ] **PENDING** Switch Line height between Auto, Pixels, and Percent in Type settings. Edit the compact field and check that the line rhythm changes while geometry scale stays put.
- [ ] **PENDING** Check positive and negative tracking in pixels and as a percentage of font size. Reset, undo, redo, and reload.
- [ ] **PENDING** Check Left, Center, Right and Justify on wrapped Latin/RTL paragraphs. Check the current Variable panel and compact controls in light, dark and custom themes at narrow widths.

## 7R.4B text drag placement

- [ ] **PENDING** Draw a text frame at 100% and zoomed sizes. Confirm the editing frame and committed layer match the drag in authored units.
- [ ] **PENDING** Enter a nested rotated and reflected group, drag a text frame along its local axes, and confirm the frame follows those axes and stays under the group.
- [ ] **PENDING** Leave an empty draft and verify it adds no layer. Undo and redo a completed placement once.
- [ ] **PENDING** Resize a scaled fixed text frame inside a transformed group. Confirm the opposite corner stays anchored and the font size and scale stay constant. Undo and redo once.
- [ ] **PENDING** Set top, middle and bottom alignment. Compare the Design text and inline caret with Playground Preview and a generated preview. With overflowing text, confirm the first line stays at the top.

Auto-width and auto-height frames, mode-specific resizing, dedicated text Fill, additional typography details, and the complete 7R.4 parity run are still outstanding.
