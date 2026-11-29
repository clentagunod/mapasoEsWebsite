/** Resolves a "public" folder path, even when the site is hosted in a sub-folder. */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
