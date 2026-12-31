/** the parts of each main page, in one place: the page shows them on top, and holding its button in the bottom bar opens them at once */
export const SUBS: Record<'squad' | 'market' | 'world' | 'club', [string, string][]> = {
  squad: [['tac', 'Tactics'], ['list', 'Players'], ['train', 'Training'], ['acad', 'Youth']],
  market: [['find', 'Find'], ['short', 'Shortlist'], ['scout', 'Scouts'], ['done', 'Deals']],
  world: [['c', 'Tables'], ['fx', 'My games'], ['rank', 'Rankings'], ['past', 'Winners']],
  club: [['car', 'Career'], ['fin', 'Money'], ['biz', 'Business'], ['fac', 'Facilities'], ['staff', 'Staff'], ['info', 'Club']],
}
