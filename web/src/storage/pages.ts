/** Every page of the section, loaded together with its texts when the section opens. */
import { addAssistantTexts } from '@/assistant/texts'
import { addStorageTexts } from './texts'

addAssistantTexts()
addStorageTexts()

export { AssistantPage } from './AssistantPage'
export { CategoriesPage } from './CategoriesPage'
export { JoinPage } from './JoinPage'
export { MenuPage } from './MenuPage'
export { OrderArchivePage } from './OrderArchivePage'
export { OrdersPage } from './OrdersPage'
export { OverviewPage } from './OverviewPage'
export { ReceiptsPage } from './ReceiptsPage'
export { RecipePage } from './RecipePage'
export { RecipesPage } from './RecipesPage'
export { RemindersPage } from './RemindersPage'
export { RulesPage } from './RulesPage'
export { ScanPage } from './ScanPage'
export { SettingsPage } from './SettingsPage'
export { ShopPage } from './ShopPage'
export { ShoppingPage } from './ShoppingPage'
export { StockPage } from './StockPage'
