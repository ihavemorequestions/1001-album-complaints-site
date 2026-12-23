# 1001 Album Complaints website

A robot (GitHub Actions) runs every day. It reads the podcast feed, adds a page for
any new episode, transcribes it, and publishes the site. You don't need to do anything
when an episode comes out.

## Setup

### 1. Put this folder on GitHub
1. Make a free account at github.com and install GitHub Desktop (desktop.github.com). Sign in.
2. In GitHub Desktop: File > Add Local Repository, and choose this folder.
3. It will say the folder isn't a repository yet. Click "create a repository", then "Create Repository".
4. Click "Publish repository". Untick "Keep this code private" (free hosting needs a public repository).

### 2. Turn on hosting
1. On github.com, open the repository, then Settings > Pages.
2. Under "Build and deployment", set Source to "GitHub Actions".
3. Open the Actions tab, choose "Update website", then "Run workflow".
   A red X on the very first automatic run is normal: hosting wasn't on yet.
4. When it has a green tick, Settings > Pages shows the address of your preview site.

### 3. Turn on transcripts
Episodes 290 and 291 already have theirs, from Spotify.
1. In the repository: Settings > Secrets and variables > Actions > New repository secret.
   Name: ASSEMBLYAI_API_KEY   Secret: your AssemblyAI key. Never paste the key anywhere else.
2. Small test: Actions > Update website > Run workflow, type 3 in the box, run it.
   It does 3 older episodes plus any new ones from the last 3 weeks. Read them on the site.
3. Backfill: run it again with 100 in the box. Newest episodes go first.
   Repeat for more. The "Transcribe episodes" step says how many are left.
If GitHub emails you that a run failed, open that step. If it mentions your balance,
add funds at assemblyai.com. The site itself still updated.

### 4. Connect 1001albumcomplaints.com
1. GitHub first: Settings > Pages > Custom domain, enter 1001albumcomplaints.com, Save.
2. At the company where you bought the domain, remove the forwarding to Linktree.
3. In its DNS settings, remove old A, AAAA and CNAME records for "@" and "www" only
   (leave MX and TXT records alone, they may run your email), then add:
   - A record, name @, value 185.199.108.153
   - A record, name @, value 185.199.109.153
   - A record, name @, value 185.199.110.153
   - A record, name @, value 185.199.111.153
   - CNAME record, name www, value YOUR-GITHUB-USERNAME.github.io
4. Run the workflow once more. Important: pages look unstyled on the domain until you do.
5. Within a day, tick "Enforce HTTPS" in Settings > Pages.

### 5. Tell Google
1. At search.google.com/search-console add a "Domain" property for 1001albumcomplaints.com.
   Google gives you a TXT record to add in the same DNS settings.
2. Open Sitemaps and submit https://1001albumcomplaints.com/sitemap.xml

## Changing things later
In GitHub Desktop, click "Fetch origin" / "Pull origin" before you edit, because the
robot saves changes too. After an edit: write a short summary, "Commit to main", "Push origin".

- Podcast app buttons, links, site address: config.mjs
- Names the transcripts keep getting wrong: "corrections" in config.mjs
- Promos to leave out of transcripts: "skip" and "skipRepeats" in config.mjs
- Colors and layout: static/style.css
- Show notes: edit the episode in ART19. The site picks it up the next day.
- Longer write-ups for popular albums: see content/HOW-TO.txt
- Your own transcript: put Spotify's .srt or .vtt file in data/transcripts/ without
  renaming it. It is used instead of the automatic one.
- Never delete data/episodes.json: it keeps every page address permanent.
