# Stage 11. Website integration

**Current step** 11.8 [Removal of the old API fields](https://github.com/Pcinnabon/LifeBase/issues/329), only after the release with the new Workouts and Health is on the server

Bring the design from the [versioned boards](design/mockups/README.md) to the website and the installed web app. There is no separate showcase stage, the existing showcase and its tests stay. Follow the [review rules](docs/architecture/design.md#web-design-review): a screen is integrated only after the author approves its boards.

Step 11.1 ([review](https://github.com/Pcinnabon/LifeBase/issues/289)) compared all boards with the website and the API. Step 11.2 ([approval](https://github.com/Pcinnabon/LifeBase/issues/293)) approved the boards of sign-in, onboarding, Today, Sections, Profile, Watchlists, Workouts and Health. Step 11.3 ([foundation](https://github.com/Pcinnabon/LifeBase/issues/294)) brought the shared components, the frame of a page, sign-in, onboarding, Today, Sections and Profile to the website. Step 11.4 ([Watchlists](https://github.com/Pcinnabon/LifeBase/issues/209)) brought the new Watchlists. Step 11.5 ([Workouts](https://github.com/Pcinnabon/LifeBase/issues/210)) brought one kind of program with stages and versions, and all pages of Workouts. Step 11.6 ([Health](https://github.com/Pcinnabon/LifeBase/issues/250)) made body weight and its goal a section of their own. Step 11.7 ([system screens](https://github.com/Pcinnabon/LifeBase/issues/213)) brought the installation guides, the page of a broken screen and white blocks to all of Workouts, and walked the journeys end to end.

| Step | Scope | Release |
| --- | --- | --- |
| [11.8](https://github.com/Pcinnabon/LifeBase/issues/329) | Remove the API fields that only the former Workouts pages read. An installed app may run the previous website until its first start after the release, so the release comes first. | Yes |

A release still needs the author's request. New features drawn on the boards wait in the milestone [After Stage 11](https://github.com/Pcinnabon/LifeBase/milestone/12) and are worked on right after this stage. Hide them on the website until then.

Finish when the release is out and the old fields are removed. Apply the [handoff rules](.agents/skills/session-and-roadmap/SKILL.md#step-and-stage-handoff).
