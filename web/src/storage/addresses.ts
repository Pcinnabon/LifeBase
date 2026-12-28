import { storage } from '@/sections'

/** The addresses of the section's pages. */
export const OVERVIEW = storage.path
export const STOCK = `${OVERVIEW}/stock`
export const STOCK_GONE = `${STOCK}?show=gone`
export const SCAN = `${OVERVIEW}/scan`
export const RECEIPTS = `${OVERVIEW}/receipts`
export const SHOPPING = `${OVERVIEW}/shopping`
/** The list for the shop itself, with nothing else around it. */
export const SHOP = `${SHOPPING}/shop`
/** What is ordered somewhere and comes later. */
export const ORDERS = `${OVERVIEW}/orders`
export const ORDER_ARCHIVE = `${ORDERS}/archive`
export const MENU = `${OVERVIEW}/menu`
export const RECIPES = `${OVERVIEW}/recipes`
export const ASSISTANT = `${RECIPES}/assistant`
export const SETTINGS = `${OVERVIEW}/settings`
export const CATEGORIES = `${OVERVIEW}/categories`
export const REMINDERS = `${OVERVIEW}/reminders`
export const RULES = `${OVERVIEW}/rules`

export const recipeAddress = (recipeId: string) => `${RECIPES}/${recipeId}`
