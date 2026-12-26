# Hitesh Rana

My personal portfolio website.

**Website:** [hitesh22rana.github.io](https://hitesh22rana.github.io/)

A portfolio site with my projects, AI-assisted experiments, work history, resume, and blogs under `blogs/`. Built with HTML, CSS, and JavaScript, using Geist, light and dark themes, and reduced-motion support.

Hosted on GitHub Pages from the root of the `main` branch. No build step is required.

## Search and sharing

`index.html` contains canonical, social-card, and Person/ProfilePage metadata. `social-preview.png` is used only for link previews. `robots.txt` and `sitemap.xml` expose the home page, the blogs index, and each post; section anchors are not separate pages.

`llms.txt` links to a Markdown snapshot in `llms-full.txt`. Update that snapshot whenever the biography, projects, or work history change; its Writings list is generated from `posts.json` (see Blogs below). If JSON-LD changes outside the generator, update its SHA-256 hash in the Content Security Policy too.

Subscribe to portfolio updates at [feed.xml](https://hitesh22rana.github.io/feed.xml). Blog items in the feed are generated from `posts.json`; hand-written items go between the `posts` markers in `feed.xml` with a unique GUID and publication date, and the generator keeps them and sorts everything by date.

## Blogs

Posts are hand-written HTML at `blogs/<slug>/index.html`, listed in the Writings section of `index.html` (the navbar anchors there as "blogs") and on the blogs index at `blogs/index.html`, served at `/blogs/`. There is no build step: code blocks are styled in `style.css` and diagrams are inline SVG in the site palette, animated in `motion.js` where it helps (reduced-motion and no-JS keep the finished diagram). The same footer markup is reused on every page, pinned to the bottom by the flex page layout in `style.css`. The blog lists are generated from `posts.json` by `generate-posts.mjs`, a dev tool only: the output is committed static files, so serving still needs no build step. When adding a post, write `blogs/<slug>/index.html` as before, add an entry to `posts.json` (`slug`, `title`, `date` as YYYY-MM-DD, `readMinutes`, `summary`, `llmsDescription`, and optional `feedDescription` defaulting to `summary`; same-date posts keep `posts.json` order), run `node generate-posts.mjs`, and commit the generated output with the post. That updates the Writings list, the blogs index list and its `blogPost` JSON-LD (including that page's CSP hash), `sitemap.xml` (including the `/blogs/` lastmod), the `feed.xml` blog items, and the `llms-full.txt` Writings list. Per-post page metadata is still hand-written in the post page itself, and the generator fails if the page is missing, has no entry, or its title, date or read time drifts from `posts.json`. `posts.json` and `generate-posts.mjs` sit at the repo root, so GitHub Pages serves them too; they hold only already-public post metadata, so never put a draft entry in before its page exists. `node generate-posts.mjs --check` verifies the lists are in sync. If a post carries JSON-LD, put its SHA-256 hash in that page's Content Security Policy. Shared assets (`style.css`, `theme.js`, `gsap.min.js`, `motion.js`) are referenced with a `?v=` content hash (first 8 chars of SHA-256) on every page; when one changes, update its hash everywhere, or returning visitors keep the cached copy and new diagrams render static.
