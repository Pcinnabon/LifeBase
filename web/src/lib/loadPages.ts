/** The file with the pages of a section did not reach the browser: no network, or the
 * server is down. Anything else a page throws is a mistake in its code. */
export class PagesNotLoaded extends Error {
  constructor(cause: unknown) {
    super('The pages of a section did not load', { cause })
    this.name = 'PagesNotLoaded'
  }
}

/** Waits for `import()` of a section's pages and marks its failure. */
export async function loadPages<Pages>(pages: Promise<Pages>): Promise<Pages> {
  try {
    return await pages
  } catch (error) {
    throw new PagesNotLoaded(error)
  }
}
