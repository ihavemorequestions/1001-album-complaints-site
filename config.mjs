// Everything you're likely to want to change lives in this file.
export default {
  siteUrl: 'https://1001albumcomplaints.com',
  feedUrl: 'https://rss.art19.com/1001-album-complaints',
  name: '1001 Album Complaints',
  tagline: "Classic albums' full backstories, told by musicians who love to nitpick the details.",

  // Podcast apps, in the order shown. The first two get the big yellow buttons,
  // the next two sit beside "More apps", and the rest open from it.
  follow: {
    Spotify: 'https://open.spotify.com/show/42EiJkNhsc2nEGx9jIvc3Y',
    'Apple Podcasts': 'https://podcasts.apple.com/us/podcast/1001-album-complaints/id1573078761',
    'Amazon Music': 'https://music.amazon.com/podcasts/860ced80-4176-4e08-888b-07b3b316fa58/1001-album-complaints',
    'Pocket Casts': 'https://pocketcasts.com/podcast/1001-album-complaints/3d4d6db0-b2b4-0139-f5e8-0acc26574db2',
    Castbox: 'https://castbox.fm/ch/4259209',
    'Podcast Addict': 'https://podcastaddict.com/podcast/1001-album-complaints/6977332',
  },

  links: {
    patreon: 'https://www.patreon.com/1001AlbumComplaints',
    instagram: 'https://www.instagram.com/1001albumcomplaints/',
    labelInstagram: 'https://www.instagram.com/thechopunlimited/',
    mailingList: 'https://linktr.ee/1001albumcomplaints',
    email: '1001AlbumComplaints@gmail.com',
    merch: 'https://www.amazon.com/s?rh=n%3A7141123011%2Cp_4%3AThe+Chop+Unlimited',
    introArtist: 'https://open.spotify.com/artist/6iUot3X4FwzuZVHMQ4xh4P',
    outroArtist: 'https://open.spotify.com/artist/4ehOaXsBSc6eMO2fnveJU2',
    ourMusic: 'https://open.spotify.com/playlist/0M8Zb9Njt4NlJlOHjoYqFw',
  },

  transcripts: {
    model: 'assemblyai-stt-3-7',
    // New episodes published within this many days are transcribed automatically.
    // Older ones are only transcribed when you ask for them (the "backfill" box).
    recentDays: 21,
    // Names the software keeps mishearing. Fixed on every page, in every transcript.
    corrections: [
      [/\bAlan\b(?!\s+[A-Z])/g, 'Allan'], // leaves "Alan McGee" and other full names alone
      [/\bD(?:y|ia|i)m[ea]r[yi]\b|\bDime Ray\b/g, 'Dimery'],
      [/\bKriskow\b|\bChris Gow\b/g, 'Christgau'],
      [/\bYola T[ea]ngo\b/g, 'Yo La Tengo'],
    ],
    // Promos to leave out: everything from the first phrase through the second.
    // If the second phrase isn't found nearby, nothing is removed.
    skip: [
      { from: /Wondering how we,? complainers,? are feeling about modern music/i, to: /love listening to them as well[.!]?/i },
    ],
    // Also leave out any passage of 60+ words repeated nearly word for word in 5+
    // episodes. The first 1,000 and last 300 words of each episode (your intro and
    // sign-off) are never touched. Set to false to turn this off.
    skipRepeats: { episodes: 5, shortest: 60, keepOpening: 1000, keepEnding: 300 },
  },
};
