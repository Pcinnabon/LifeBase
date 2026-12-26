/** Every page of the section, loaded together with its texts when the section opens. */
import { addAssistantTexts } from '@/assistant/texts'
import { addExpensesTexts } from './texts'
import './expenses.css'

addAssistantTexts()
addExpensesTexts()

export { AddPage } from './AddPage'
export { AssistantPage } from './AssistantPage'
export { BankPage } from './BankPage'
export { CategoriesPage } from './CategoriesPage'
export { OverviewPage } from './OverviewPage'
export { ProductPage } from './ProductPage'
export { ProductsPage } from './ProductsPage'
export { QuestionsPage } from './QuestionsPage'
export { RemindersPage } from './RemindersPage'
export { RulesPage } from './RulesPage'
export { SellerPage } from './SellerPage'
export { SellersPage } from './SellersPage'
export { SettingsPage } from './SettingsPage'
export { TransactionsPage } from './TransactionsPage'
export { UploadPage } from './UploadPage'
export { UploadsPage } from './UploadsPage'
