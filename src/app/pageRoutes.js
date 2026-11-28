export const validPages = ['home', 'discover', 'learning', 'teaching', 'requests', 'classroom', 'profile']

// "#discover/abc123" belongs to the "discover" page, so only the part before the first "/" picks the page.
export const readPageFromLocation = () => {
  const requestedPage = window.location.hash.slice(1).split('/')[0]
  if (requestedPage === 'posts') return 'discover'
  return validPages.includes(requestedPage) ? requestedPage : 'home'
}

// "#discover/abc123" -> "abc123" (the open course on the Discover page), otherwise "".
export const readCourseIdFromLocation = () => {
  const [page, ...rest] = window.location.hash.slice(1).split('/')
  if (page !== 'discover' || !rest.length) return ''
  try { return decodeURIComponent(rest.join('/')) } catch { return '' }
}