export const recapArtwork = '/rive/recap-stories.riv';
export const storyPoster = (storyId: string) => `/rive/recap-stories/${storyId}.webp`;

export function artworkFor(chapterId: string | undefined, lead: boolean) {
  const chapterArtwork = chapterId === 'crowd' ? 'welcome'
    : chapterId === 'membership' ? 'chapters'
    : chapterId === 'first-share' ? 'hit'
    : chapterId === 'top-reactors' ? 'given'
    : chapterId === 'top-receivers' ? 'received'
    : chapterId === 'credits' ? 'recap'
    : chapterId ?? 'welcome';
  return lead ? `lead-${chapterArtwork}` : chapterArtwork;
}
