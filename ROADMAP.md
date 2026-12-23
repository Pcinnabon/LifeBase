# Stage 11. Website integration

**Current step** 11.2 [Mockup revision, removal of unneeded screens and approval](https://github.com/Pcinnabon/LifeBase/issues/293)

Bring the design from the [versioned boards](design/mockups/README.md) to the website and the installed web app. There is no separate showcase stage, the existing showcase and its tests stay. Follow the [review rules](docs/architecture/design.md#web-design-review): a screen is integrated only after the author approves its boards.

Step 11.1 ([review](https://github.com/Pcinnabon/LifeBase/issues/289)) compared all boards with the website and the API. Step 11.2 changes no website code: the author reviews the boards group by group. Sign-in, onboarding, Today, Sections, Profile, Watchlists, Workouts and Health are approved. The other steps bring the approved design to the features that exist today and never drop one of them.

| Step | Scope | Release |
| --- | --- | --- |
| [11.2](https://github.com/Pcinnabon/LifeBase/issues/293) | Variants of the style, the top bar and the illustrated screens, removal of unneeded screens, decided changes, approval of every group. The new look is on every board and the unneeded screens are gone. Sign-in, onboarding, Today, Sections, Profile, Watchlists, Workouts and Health are approved. Left: the system journeys. | |
| [11.3](https://github.com/Pcinnabon/LifeBase/issues/294) | Shared components and shell, sign-in, onboarding, Today, Sections, Profile. | Yes |
| [11.4](https://github.com/Pcinnabon/LifeBase/issues/209) | Watchlists: lists, entries, rating, members, invitations, labels. | Yes |
| [11.5](https://github.com/Pcinnabon/LifeBase/issues/210) | Workouts: session, timer, programs, practices, calendar, statistics. | |
| [11.6](https://github.com/Pcinnabon/LifeBase/issues/250) | Health: weight and its goal move from Workouts. | Yes |
| [11.7](https://github.com/Pcinnabon/LifeBase/issues/213) | Installation, updates, offline work, journeys end to end, documentation. | Yes |

A release still needs the author's request. New features drawn on the boards wait in the milestone [After Stage 11](https://github.com/Pcinnabon/LifeBase/milestone/12) and are worked on right after this stage. Hide them on the website until then.

Finish when every approved screen is live on both widths, the journeys work end to end and the release is out. Apply the [handoff rules](.agents/skills/session-and-roadmap/SKILL.md#step-and-stage-handoff).
