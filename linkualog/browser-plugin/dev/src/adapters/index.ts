import { getVideoPage, YouTubeAdapter } from './YouTubeAdapter';

let current: YouTubeAdapter | null = null;

export function getAdapter() {
  const page = getVideoPage(window.location);
  if (!page) current = null;
  else if (current?.page.id !== page.id || current.page.shorts !== page.shorts) {
    current = new YouTubeAdapter(page);
  }
  return current;
}
