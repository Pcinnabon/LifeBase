/** Every page of the section, loaded together with its texts when the section opens. */
import { addWorkoutsTexts } from './texts'
import './workouts.css'

addWorkoutsTexts()

export { CalendarPage } from './calendar/CalendarPage'
export { EditorPage, NewEditorPage } from './editor/EditorPage'
export {
  NewByAssistantPage,
  UpdateByAssistantPage,
} from './programs/AssistantPage'
export { PreviewPage } from './programs/PreviewPage'
export { ProgramPage } from './programs/ProgramPage'
export { ProgramsPage } from './programs/ProgramsPage'
export { SamplesPage } from './programs/SamplesPage'
export { SessionPage } from './session/SessionPage'
export { SetupPage } from './SetupPage'
export { StatsPage } from './stats/StatsPage'
export { TodayPage } from './today/TodayPage'
export { WeightPage } from './WeightPage'
export { WorkoutOrderPage } from './WorkoutOrderPage'
