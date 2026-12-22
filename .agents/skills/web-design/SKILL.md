---
name: web-design
description: The LifeBase workflow for screens and mockups (the versioned boards in design/mockups, reuse of Design system components, approval by the author before integration, updating the showcase). Use whenever you draw or change a mockup, add or change a screen or a shared component of the website, or change the design tokens.
---

# Web design workflow

- Follow the design review rules (`docs/architecture/design.md`, "Web design review").
- Use the versioned boards (`design/mockups/README.md`) and run `npm --prefix web run mockups:check` before submitting changes.
- Keep mockups as static HTML and CSS on a canvas that supports selecting elements and text.
- Use only shared Design system components and states in mockups.
- If one is missing, add it to the Design system first, then reuse that same template and style.
- Link each selectable instance to its exact library variant.
- Never copy a component or override its appearance in a screen.
- Approved boards go straight to the website and the installed web app, there is no separate showcase stage: build interactive behavior in the real components in `web/src/`.
- Integrate a screen only after the author has approved its boards.
- Keep the existing showcase and its screenshot tests working and update them when a component they show changes.
- Extending or removing the showcase is a separate task.
- Native design and implementation are separate deferred work.
