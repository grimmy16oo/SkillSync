export const validPages = ['home', 'discover', 'learning', 'teaching', 'requests', 'classroom', 'profile']

export const pagePath = page => (page === 'home' || !validPages.includes(page) ? '/' : `/${page}`)