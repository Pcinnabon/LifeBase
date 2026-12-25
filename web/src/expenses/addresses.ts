import { expenses } from '@/sections'

/** The addresses of the section's pages. */
export const OVERVIEW = expenses.path
export const TRANSACTIONS = `${OVERVIEW}/transactions`
export const PRODUCTS = `${OVERVIEW}/products`
export const SELLERS = `${OVERVIEW}/sellers`
export const QUESTIONS = `${OVERVIEW}/questions`
export const UPLOAD = `${OVERVIEW}/upload`
export const NEW_BANK = `${OVERVIEW}/banks/new`
export const ADD = `${OVERVIEW}/add`
export const ASSISTANT = `${OVERVIEW}/assistant`
export const SETTINGS = `${OVERVIEW}/settings`
export const CATEGORIES = `${OVERVIEW}/categories`
export const RULES = `${OVERVIEW}/rules`
export const REMINDERS = `${OVERVIEW}/reminders`

export const monthAddress = (month: string) => `${OVERVIEW}?month=${month}`

export const uploadAddress = (bank: string) =>
  `${UPLOAD}?bank=${encodeURIComponent(bank)}`

/** A new template for a bank of the member's own. */
export const bankAddress = (bankId: string) => `${OVERVIEW}/banks/${bankId}`

/** The transactions of a month, of one category or without any ("none"). */
export const categoryAddress = (month: string, categoryId: string | null) =>
  `${TRANSACTIONS}?month=${month}&category=${categoryId ?? 'none'}`

export const productAddress = (productId: string) => `${PRODUCTS}/${productId}`

export const sellerAddress = (sellerId: string) => `${SELLERS}/${sellerId}`
