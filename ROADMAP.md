# Stage 11. Website integration

**Current step** 11.4 [Watchlists](https://github.com/Pcinnabon/LifeBase/issues/209)

Bring the design from the [versioned boards](design/mockups/README.md) to the website and the installed web app. There is no separate showcase stage, the existing showcase and its tests stay. Follow the [review rules](docs/architecture/design.md#web-design-review): a screen is integrated only after the author approves its boards.

Step 11.1 ([review](https://github.com/Pcinnabon/LifeBase/issues/289)) compared all boards with the website and the API. Step 11.2 ([approval](https://github.com/Pcinnabon/LifeBase/issues/293)) approved the boards of sign-in, onboarding, Today, Sections, Profile, Watchlists, Workouts and Health. The boards of installation and recovery are approved in step 11.7, before they are integrated. Step 11.3 ([foundation](https://github.com/Pcinnabon/LifeBase/issues/294)) brought the shared components, the frame of a page, sign-in, onboarding, Today, Sections and Profile to the website; the pages of Watchlists and Workouts already use the new components in their old layout. The remaining steps bring the approved design to the features that exist today and never drop one of them, except where the author agreed to it.

| Step | Scope | Release |
| --- | --- | --- |
| [11.4](https://github.com/Pcinnabon/LifeBase/issues/209) | Watchlists: lists, entries, rating, members, invitations, labels. | Yes |
| [11.5](https://github.com/Pcinnabon/LifeBase/issues/210) | Workouts with the [agreed new functions](docs/architecture/workouts-next.md). First the API and data: format 2, versions, stages, the weekday fix, conversion of existing programs after a backup. Then the screens: session, timer, programs, assistant, calendar, statistics. | |
| [11.6](https://github.com/Pcinnabon/LifeBase/issues/250) | Health: weight and its goal move from Workouts. | Yes |
| [11.7](https://github.com/Pcinnabon/LifeBase/issues/213) | Approval of the system boards ([#270](https://github.com/Pcinnabon/LifeBase/issues/270), [#271](https://github.com/Pcinnabon/LifeBase/issues/271)), then installation, updates, offline work, journeys end to end, documentation. | Yes |

A release still needs the author's request. New features drawn on the boards wait in the milestone [After Stage 11](https://github.com/Pcinnabon/LifeBase/milestone/12) and are worked on right after this stage. Hide them on the website until then.

Finish when every approved screen is live on both widths, the journeys work end to end and the release is out. Apply the [handoff rules](.agents/skills/session-and-roadmap/SKILL.md#step-and-stage-handoff).
